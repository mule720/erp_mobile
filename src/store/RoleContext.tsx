import React, { createContext, useContext, useEffect, useMemo, useState, useCallback, useRef } from 'react';
import { AppState } from 'react-native';
import { gql } from '../api/graphql';
import { useAuth } from './AuthContext';
import { Access, MenuItem, allowedPaths, screenAllowed, visibleMenu } from '../lib/access';
import { PLATFORM_MENU, WEB_MENU } from '../lib/webMenu';
import { pagesOf, WebPage } from '../lib/webPages';

interface Permission { name: string; module: string; }
interface Role { id: string; code: string; name: string; permissions: Permission[]; }
interface UserRole { id: string; role: Role; }

interface RoleContextValue extends Access {
  loading: boolean;
  /** True when roles or the subscription could not be read at all (first use with no connection). */
  failed: boolean;
  userRoles: UserRole[];
  roleCodes: string[];
  branchId: string | null;
  /** The web menu as this person may see it, its pages as a flat list, and which phone screens to show. */
  menu: MenuItem[];
  pages: WebPage[];
  canOpen: (screenKey: string) => boolean;
  refetch: () => void;
}

const NOTHING: Access = {
  ready: false, modules: [], branchModules: [], isStaff: false, isAdmin: false, isHRAdmin: false, isAccountant: false,
  isPayrollManager: false, isSelfServiceOnly: false, canManageOwnBilling: false, hasPermission: () => false,
};

const RoleContext = createContext<RoleContextValue>({
  ...NOTHING, loading: true, failed: false, userRoles: [], roleCodes: [], branchId: null, menu: [], pages: [],
  canOpen: () => false, refetch: () => {},
});

// The same questions the website asks.
const MY_ROLES_QUERY = `{
  myRoles { id role { id code name permissions { name module } } }
  me { isStaff isPlatformAdmin branch { id canManageBilling } }
}`;
const MY_MODULES_QUERY = `query { myTenant { activeModules } }`;
const BRANCH_MODULES_QUERY = `query($t:UUID!,$b:UUID){ moduleSubscriptions(tenantId:$t, branchId:$b){ module{ code } } }`;

const parseList = (raw: any): string[] => {
  try { const v = typeof raw === 'string' ? JSON.parse(raw) : raw; return Array.isArray(v) ? v : []; } catch { return []; }
};

interface Loaded {
  userRoles: UserRole[]; isStaff: boolean; branchId: string | null; canManageOwnBilling: boolean;
  modules: string[]; branchModules: string[];
}

export function RoleProvider({ children }: { children: React.ReactNode }) {
  const { token, tenant } = useAuth();
  const [data, setData] = useState<Loaded | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const asked = useRef(0);

  // Nothing is granted until the answers arrive. If they cannot be read, what was last shown stays (the connection
  // layer also serves the saved answers offline); with nothing at all, only what every person has is shown.
  const fetch = useCallback(async () => {
    const turn = ++asked.current;
    if (!token) { setData(null); setLoading(false); return; }
    try {
      const [roles, mine] = await Promise.all([gql<any>(MY_ROLES_QUERY), gql<any>(MY_MODULES_QUERY)]);
      if (!roles?.me || !mine?.myTenant) throw new Error('Access details are incomplete');
      const branchId: string | null = roles.me.branch?.id || null;
      let branchModules: string[] = [];
      if (branchId && tenant?.id) {
        try {
          const d = await gql<any>(BRANCH_MODULES_QUERY, { t: tenant.id, b: branchId });
          branchModules = (d?.moduleSubscriptions || []).map((m: any) => m?.module?.code).filter(Boolean);
        } catch { /* the business's own modules still apply */ }
      }
      if (turn !== asked.current) return;
      setData({
        userRoles: roles.myRoles || [],
        isStaff: !!roles.me.isStaff || !!roles.me.isPlatformAdmin,
        branchId,
        canManageOwnBilling: !!roles.me.branch?.canManageBilling,
        modules: parseList(mine.myTenant.activeModules),
        branchModules,
      });
      setFailed(false);
    } catch {
      if (turn === asked.current) setFailed(true);
    } finally {
      if (turn === asked.current) setLoading(false);
    }
  }, [token, tenant?.id]);

  useEffect(() => { setData(null); setLoading(true); fetch(); }, [fetch]);
  // A change of plan or role made elsewhere shows when the app is opened again; retry soon if the first read failed.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') fetch(); });
    return () => sub.remove();
  }, [fetch]);
  useEffect(() => {
    if (!failed) return;
    const timer = setInterval(fetch, 20_000);
    return () => clearInterval(timer);
  }, [failed, fetch]);

  const value = useMemo<RoleContextValue>(() => {
    const userRoles = data?.userRoles || [];
    const roleCodes = userRoles.map((ur) => ur.role?.code?.toLowerCase() || '');
    const permissions = new Set(userRoles.flatMap((ur) => (ur.role?.permissions || []).map((p) => p.name)));
    const isStaff = !!data?.isStaff;
    const any = (codes: string[]) => roleCodes.some((c) => codes.includes(c));
    const isAdmin = isStaff || any(['admin', 'superadmin', 'owner', 'super_admin']);
    const isHRAdmin = isAdmin || any(['hr_admin', 'hr_manager', 'hr']);
    const access: Access = {
      ready: !!data,
      modules: data?.modules || [],
      branchModules: data?.branchModules || [],
      isStaff,
      isAdmin,
      isHRAdmin,
      isAccountant: isAdmin || any(['accountant', 'finance', 'cfo', 'finance_manager']),
      isPayrollManager: isAdmin || isHRAdmin || any(['payroll', 'payroll_manager']),
      isSelfServiceOnly: !isStaff && roleCodes.length > 0 && roleCodes.every((c) => c === 'employee'),
      canManageOwnBilling: !!data?.canManageOwnBilling,
      hasPermission: (name: string) => isAdmin || permissions.has(name),
    };
    const menu = visibleMenu(WEB_MENU, PLATFORM_MENU, access);
    const paths = allowedPaths(menu);
    return {
      ...access, loading, failed, userRoles, roleCodes, branchId: data?.branchId || null, menu, pages: pagesOf(menu),
      canOpen: (key: string) => (access.ready ? screenAllowed(key, paths, access) : key === 'dashboard' || key === 'settings'),
      refetch: fetch,
    };
  }, [data, loading, failed, fetch]);

  return <RoleContext.Provider value={value}>{children}</RoleContext.Provider>;
}

export const useRole = () => useContext(RoleContext);
