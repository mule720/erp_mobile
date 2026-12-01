// Who sees what: the same rules, in the same order, as the web side menu (Sidebar.tsx). This decides what the app
// SHOWS. The server separately checks every request.

import { isZambia } from './region';

export type RoleGate = 'accountant' | 'hrAdmin' | 'payrollManager' | 'hrAdminOrPayrollManager';

export interface MenuItem {
  label: string;
  href?: string;
  children?: MenuItem[];
  codes?: string[];      // any one of these modules grants it; empty = every business
  adminOnly?: boolean;
  roleGate?: RoleGate;
  perm?: string;
}

export interface Access {
  /** false until the subscription and the person's roles are known */
  ready: boolean;
  modules: string[];
  branchModules: string[];
  isStaff: boolean;
  isAdmin: boolean;
  isHRAdmin: boolean;
  isAccountant: boolean;
  isPayrollManager: boolean;
  isSelfServiceOnly: boolean;
  canManageOwnBilling: boolean;
  hasPermission: (name: string) => boolean;
}

const SELF_SERVICE: MenuItem = { label: 'My Self-Service', href: '/hr/self-service', codes: [] };

export function visibleMenu(menu: MenuItem[], platform: MenuItem, a: Access): MenuItem[] {
  if (a.isSelfServiceOnly) return [SELF_SERVICE];
  const effective = [...a.modules, ...a.branchModules];
  const has = new Set(effective);

  const children = (item: MenuItem): MenuItem => {
    if (!item.children) return item;
    return {
      ...item,
      children: item.children.filter((c) => {
        if (c.href === '/tax/smart-invoice' && !isZambia()) return false;   // the Zambian tax office's e-invoicing
        if (c.codes?.length && !c.codes.some((code) => has.has(code))) return false;
        if (c.label === 'Billing') return a.isAdmin || a.canManageOwnBilling;
        if (c.adminOnly) return a.isAdmin;
        if (a.isAdmin) return true;
        if (c.roleGate === 'accountant') return a.isAccountant;
        if (c.roleGate === 'hrAdmin') return a.isHRAdmin;
        if (c.roleGate === 'payrollManager') return a.isPayrollManager;
        if (c.roleGate === 'hrAdminOrPayrollManager') return a.isHRAdmin || a.isPayrollManager;
        if (c.perm) return a.hasPermission(c.perm);
        return true;
      }),
    };
  };

  // Until the subscription is known show only what every business has, so nothing appears and then vanishes.
  // With no modules at all, or none known yet, only what every business has is shown: never everything.
  const base = (!a.ready ? menu.filter((i) => !i.codes?.length)
    : menu.filter((i) => !i.codes?.length || i.codes.some((c) => has.has(c))))
    .map(children)
    .filter((i) => !i.children || i.children.length > 0);

  return a.isStaff ? [...base, platform] : base;
}

/** Every page address the person may open. */
export function allowedPaths(menu: MenuItem[]): Set<string> {
  const out = new Set<string>();
  for (const item of menu) {
    if (item.href) out.add(item.href);
    for (const c of item.children || []) if (c.href) out.add(c.href);
  }
  return out;
}

/** Which pages stand behind each screen built for the phone: the screen shows when any of them is allowed. */
const SCREEN_PAGES: Record<string, string[]> = {
  sales: ['/operations/invoices', '/operations/sales-orders', '/operations/quotations'],
  pos: ['/pos'],
  purchasing: ['/supply-chain/suppliers', '/supply-chain/purchase-orders', '/supply-chain/requisitions', '/supply-chain/goods-receipt'],
  inventory: ['/inventory/products', '/inventory/stock', '/supply-chain/warehouses', '/supply-chain/stock-count'],
  finance: ['/accounting/journal-entries', '/accounting/accounts', '/accounting/reports', '/accounting/payments', '/accounting/expense-claims'],
  crm: ['/crm/customers', '/crm/leads'],
  people: ['/hr/dashboard', '/hr/self-service', '/hr/employees'],
  fixed_assets: ['/fixed-assets/register'],
  tax_hub: ['/tax'],
  projects: ['/business-suite/projects'],
  manufacturing: ['/manufacturing/work-orders', '/manufacturing/bom'],
  firm_clients: ['/practice'],
  accountants: ['/settings/accountants'],
};

/** May this screen of the app be shown? `paths` is what visibleMenu allowed. */
export function screenAllowed(key: string, paths: Set<string>, a: Access): boolean {
  if (a.isSelfServiceOnly) return key === 'self_service' || key === 'settings';
  if (key === 'self_service') return false;
  if (SCREEN_PAGES[key]) return SCREEN_PAGES[key].some((p) => paths.has(p));
  if (key === 'setup') return paths.has('/setup/import');
  if (key === 'plan_advisor') return a.isAdmin;
  if (key === 'sub_admin') return a.isStaff;
  if (key === 'capture') return paths.has('/operations/invoices') || paths.has('/accounting/journal-entries')
    || paths.has('/supply-chain/purchase-orders') || paths.has('/supply-chain/goods-receipt');
  return true; // dashboard, AI centre, assistant, all features, settings
}
