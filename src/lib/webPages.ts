// The web app's pages as the phone lists them. Which ones exist, and who may see them, comes from the web menu
// (webMenu.ts, generated); this only says which have a screen built for the phone.
import type { MenuItem } from './access';

export interface WebPage { group: string; label: string; path: string; native?: string }

const NATIVE: Record<string, string> = {
  "/dashboard": "dashboard",
  "/crm/customers": "crm",
  "/crm/leads": "crm",
  "/operations/sales-orders": "sales",
  "/operations/invoices": "sales",
  "/operations/quotations": "sales",
  "/pos": "pos",
  "/supply-chain/suppliers": "purchasing",
  "/supply-chain/purchase-orders": "purchasing",
  "/supply-chain/goods-receipt": "purchasing",
  "/supply-chain/three-way-match": "purchasing",
  "/supply-chain/supplier-evaluation": "purchasing",
  "/supply-chain/stock-count": "inventory",
  "/supply-chain/warehouses": "inventory",
  "/supply-chain/forecast": "purchasing",
  "/manufacturing/work-orders": "manufacturing",
  "/manufacturing/planner": "manufacturing",
  "/manufacturing/bom": "manufacturing",
  "/inventory/products": "inventory",
  "/inventory/stock": "inventory",
  "/inventory/categories": "inventory",
  "/inventory/expiry": "inventory",
  "/inventory/wastage": "inventory",
  "/accounting/journal-entries": "finance",
  "/accounting/payments": "finance",
  "/accounting/expense-claims": "finance",
  "/accounting/petty-cash": "finance",
  "/accounting/posting-center": "finance",
  "/accounting/bank-reconciliation": "finance",
  "/accounting/budget": "finance",
  "/accounting/reports": "finance",
  "/accounting/ageing": "finance",
  "/hr/employees": "people",
  "/hr/payroll": "people",
  "/hr/compliance": "people",
  "/hr/reports": "people",
  "/hr/attendance": "people",
  "/hr/timesheets": "people",
  "/hr/overtime": "people",
  "/hr/leave": "people",
  "/hr/loans": "people",
  "/fixed-assets/register": "fixed_assets",
  "/fixed-assets/depreciation": "fixed_assets",
  "/fixed-assets/maintenance": "fixed_assets",
  "/fixed-assets/categories": "fixed_assets",
  "/tax": "tax_hub",
  "/tax/rates": "tax_hub",
  "/tax/calendar": "tax_hub",
  "/tax/reports": "tax_hub",
  "/tax/smart-invoice": "tax_hub",
  "/business-suite/projects": "projects",
  "/business-suite/service-tickets": "projects",
  "/setup/import": "setup",
  "/settings/ai-centre": "ai_centre",
  "/settings/users": "setup",
  "/settings/roles": "setup",
  "/settings/accountants": "accountants",
  "/practice": "firm_clients"
};

const SINGLE_GROUP: Record<string, string> = { '/dashboard': 'Home & help', '/help/training': 'Home & help', '/practice': 'Home & help' };

/** One flat list, in the web's order, of whatever menu the person is allowed. */
export function pagesOf(menu: MenuItem[]): WebPage[] {
  const out: WebPage[] = [];
  for (const item of menu) {
    if (item.href) out.push({ group: SINGLE_GROUP[item.href] || (item.href.startsWith('/business-suite') ? 'Business suite' : item.label), label: item.label, path: item.href, native: NATIVE[item.href] });
    for (const c of item.children || []) if (c.href) out.push({ group: item.label, label: c.label, path: c.href, native: NATIVE[c.href] });
  }
  return out;
}

export const MODULE_GROUPS: Record<string, string[]> = {
  sales: ['Sales'], crm: ['Sales'], pos: ['Sales'],
  purchasing: ['Purchasing'], inventory: ['Inventory'], manufacturing: ['Manufacturing'],
  finance: ['Accounting', 'Treasury', 'Financial Management', 'Costing', 'Finance Reports & Analysis'],
  people: ['People (HR)'], fixed_assets: ['Fixed Assets'], tax_hub: ['Tax Hub'], projects: ['Business suite'],
  setup: ['Setup & Import', 'Settings'], settings: ['Settings'],
};
