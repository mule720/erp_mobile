// The tabs inside the phone's screens follow the same rules as the menu: a tab shows when the person may open at
// least one of the web pages it stands for.
import { useMemo } from 'react';
import { useRole } from '../store/RoleContext';

export const TAB_PAGES: Record<string, Record<string, string[]>> = {
  sales: { invoices: ['/operations/invoices'], orders: ['/operations/sales-orders'], quotations: ['/operations/quotations'], credit_notes: ['/operations/invoices'] },
  crm: { customers: ['/crm/customers'], leads: ['/crm/leads'] },
  purchasing: {
    po: ['/supply-chain/purchase-orders'], goodsreceipt: ['/supply-chain/goods-receipt'], threewaymatch: ['/supply-chain/three-way-match'],
    suppliers: ['/supply-chain/suppliers'], evaluation: ['/supply-chain/supplier-evaluation'], forecast: ['/supply-chain/forecast'],
    products: ['/inventory/products'], inventory: ['/inventory/stock', '/supply-chain/warehouses'],
  },
  inventory: {
    products: ['/inventory/products'], categories: ['/inventory/categories'], stock: ['/inventory/stock'], expiry: ['/inventory/expiry'],
    wastage: ['/inventory/wastage'], warehouses: ['/supply-chain/warehouses'], stockcount: ['/supply-chain/stock-count'],
  },
  finance: {
    overview: ['/accounting/reports'], posting: ['/accounting/posting-center'], ageing: ['/accounting/ageing'], budget: ['/accounting/budget'],
    journals: ['/accounting/journal-entries'], payments: ['/accounting/payments'], expenses: ['/accounting/expense-claims'],
    petty: ['/accounting/petty-cash'], bankrec: ['/accounting/bank-reconciliation'], reports: ['/accounting/reports'], statements: ['/accounting/reports'],
    treasury: ['/accounting/cash-position', '/accounting/payment-runs', '/accounting/cheques', '/accounting/cash-forecast', '/accounting/debt', '/accounting/fx-exposure'],
    finmgr: ['/accounting/close', '/accounting/period-lock', '/accounting/accruals', '/accounting/variance-review', '/accounting/management-pack', '/accounting/journal-controls'],
    costing: ['/accounting/cost-centres', '/accounting/standard-costs', '/accounting/job-costing', '/accounting/profit-after-costs', '/accounting/stock-valuation', '/accounting/costs-and-cash'],
  },
  people: {
    overview: ['/hr/dashboard'], employees: ['/hr/employees'], leave: ['/hr/leave', '/hr/self-service'], payroll: ['/hr/payroll'], loans: ['/hr/loans'],
    overtime: ['/hr/overtime'], compliance: ['/hr/compliance'], payrollreports: ['/hr/reports', '/hr/statutory'], attendance: ['/hr/attendance'], timesheets: ['/hr/timesheets'],
  },
  fixed_assets: { register: ['/fixed-assets/register'], depreciation: ['/fixed-assets/depreciation'], categories: ['/fixed-assets/categories'], maintenance: ['/fixed-assets/maintenance'] },
  tax_hub: { overview: ['/tax'], rates: ['/tax/rates'], vat: ['/tax/reports'], einvoice: ['/tax/smart-invoice'], calendar: ['/tax/calendar'] },
  projects: { projects: ['/business-suite/projects'], tickets: ['/business-suite/service-tickets'] },
  manufacturing: { planner: ['/manufacturing/planner'], recipes: ['/manufacturing/bom'], orders: ['/manufacturing/work-orders'], alerts: ['/manufacturing/intelligence'] },
  setup: { company: ['/settings/general'], users: ['/settings/users'], roles: ['/settings/roles'], import: ['/setup/import'], coa: ['/accounting/accounts'] },
};

/** The tabs this person may see on a screen, and which one is showing (the picked one, or the first allowed). */
export function useAllowedTabs<T extends { key: string }>(screen: string, all: T[], picked: string) {
  const { pages } = useRole();
  const tabs = useMemo(() => {
    const open = new Set(pages.map((p) => p.path));
    return all.filter((t) => !TAB_PAGES[screen]?.[t.key] || TAB_PAGES[screen][t.key].some((p) => open.has(p)));
  }, [pages, screen, all]);
  return { tabs, tab: tabs.some((t) => t.key === picked) ? picked : (tabs[0]?.key || '') };
}
