// Helps a person find modules by their job or in their own words. The phone app has an identical copy of this file
// (src/lib/moduleFinder.ts): change both together. Prices and what a module needs come from the server.

export interface Role { key: string; label: string; suggests: string[] }

export const ROLES: Role[] = [
  { key: "shop", label: "Shop owner or cashier", suggests: ["pos", "supply_chain"] },
  { key: "stores", label: "Stores and stock manager", suggests: ["supply_chain", "advanced_inventory"] },
  { key: "buying", label: "Procurement officer", suggests: ["supply_chain", "procurement_pro"] },
  { key: "sales", label: "Sales and marketing manager", suggests: ["sales", "crm_sales_pro"] },
  { key: "accountant", label: "Accountant or bookkeeper", suggests: ["finance", "tax", "advanced_accounting"] },
  { key: "finance", label: "Financial manager", suggests: ["finance", "financial_management", "costing"] },
  { key: "treasury", label: "Treasury manager", suggests: ["finance", "treasury"] },
  { key: "hr", label: "Human resources manager", suggests: ["human_resources", "hr_self_service", "payroll"] },
  { key: "payroll", label: "Payroll officer", suggests: ["payroll"] },
  { key: "production", label: "Production manager", suggests: ["manufacturing", "quality_management"] },
  { key: "assets", label: "Assets, fleet or maintenance", suggests: ["fixed_assets", "maintenance_management"] },
  { key: "projects", label: "Project manager", suggests: ["project_operations"] },
  { key: "director", label: "Director or owner (reports)", suggests: ["data_lake_bi", "financial_management"] },
  { key: "it", label: "IT and systems", suggests: ["integration_marketplace"] },
  { key: "firm", label: "Accounting firm", suggests: ["finance", "multi_company"] },
];

/** What each module is for, in everyday words, and the other words people search for it by. */
export const GUIDE: Record<string, { does: string; words: string }> = {
  pos: { does: "Sell at a counter: scan, take cash, card and mobile money, and keep your products and stock.", words: "till point of sale cashier shop receipt barcode retail restaurant" },
  supply_chain: { does: "Suppliers, purchase orders, goods received, stock counts and transfers.", words: "inventory stock warehouse purchasing suppliers goods" },
  sales: { does: "Customers, quotations, orders, invoices and who owes you.", words: "invoice quote customers orders debtors" },
  finance: { does: "Full accounting: ledger, bills, bank reconciliation, budgets, VAT and statements.", words: "accounting books ledger journal bank reconciliation budget profit loss balance sheet vat" },
  advanced_accounting: { does: "Advanced journals, recurring entries and deeper financial reports.", words: "journals recurring reports accountant" },
  financial_management: { does: "Month-end close, period lock, accruals, variance review and the management pack.", words: "month end close accruals prepayments management pack ratios board variance audit" },
  treasury: { does: "Payment runs, cheques, 13-week cash forecast, loans, overdraft and foreign exchange.", words: "cash flow forecast loans debt overdraft cheque payments fx currency covenants" },
  costing: { does: "Cost centres, standard costs, job costing and profit after shared costs.", words: "cost centre job costing overheads variance margin valuation" },
  tax: { does: "Tax profiles, VAT and withholding returns and statutory reports.", words: "vat tax zra returns withholding smart invoice" },
  fixed_assets: { does: "Asset register, depreciation and disposals, posted to the books.", words: "assets depreciation vehicles equipment machines register" },
  human_resources: { does: "Employee records, contracts, leave, attendance and appraisals.", words: "hr employees staff leave attendance contracts appraisal recruitment" },
  hr_self_service: { does: "A staff portal for payslips, leave requests, attendance and claims.", words: "staff portal self service leave request claims payslip" },
  payroll: { does: "Pay runs, payslips, PAYE, NAPSA and NHIMA, and bank payment files.", words: "salary salaries wages payslip paye napsa nhima pay run gratuity loans" },
  crm_sales_pro: { does: "Leads, follow-ups, sales targets and customer activity.", words: "crm leads pipeline marketing follow up targets" },
  procurement_pro: { does: "Requisitions, purchase approvals, supplier comparison and spend analysis.", words: "requisition approval tender supplier evaluation three way match spend" },
  advanced_inventory: { does: "Batches, expiry dates, serial numbers and smarter reordering.", words: "batch expiry serial reorder replenishment pharmacy" },
  manufacturing: { does: "Recipes and bills of materials, production planning, work orders and costs.", words: "production factory bakery recipe bom work order mrp" },
  quality_management: { does: "Inspections, non-conformances and corrective actions.", words: "quality inspection defects compliance" },
  maintenance_management: { does: "Equipment register, service schedules, breakdowns and downtime.", words: "maintenance fleet service breakdown trucks repairs" },
  project_operations: { does: "Project budgets, tasks, people, costs and billing by project.", words: "projects jobs tasks contractor tickets" },
  data_lake_bi: { does: "Your own dashboards and reports across every module.", words: "dashboard reports analytics kpi bi" },
  integration_marketplace: { does: "API access and supported connections to other software.", words: "api integration connect software" },
  multi_company: { does: "Keep the books of many client companies, each separate.", words: "accounting firm clients companies bookkeeping practice" },
};

export interface CatalogueModule { code: string; name: string; monthlyPrice: number; yearlyPrice: number }
export interface Requirement { code: string; requires: string[] }
export interface PlanOffer { code: string; name: string; modules: string[]; monthly: number }

/** Everything that gets switched on for a choice: the chosen modules and what they cannot work without. */
export function withNeeds(chosen: string[], needs: Record<string, string[]>): string[] {
  const out: string[] = [];
  const add = (code: string, seen: Set<string>) => {
    if (out.includes(code) || seen.has(code)) return;
    seen.add(code);
    (needs[code] || []).forEach((n) => add(n, seen));
    out.push(code);
  };
  chosen.forEach((c) => add(c, new Set()));
  return out;
}

/** The server lists requirements as {code, requires:[{code}] or [code]}. */
export function needsMap(rows: any[]): Record<string, string[]> {
  return Object.fromEntries((rows || []).map((r: any) => [r.code, (r.requires || []).map((x: any) => (typeof x === "string" ? x : x.code))]));
}

/** A job narrows the list to what it usually needs; typing searches every module by name and everyday words. */
export function findModules(all: CatalogueModule[], role: string, search: string): CatalogueModule[] {
  const text = search.trim().toLowerCase();
  if (text) {
    const words = text.split(/\s+/);
    return all.filter((m) => {
      const hay = `${m.name} ${GUIDE[m.code]?.does || ""} ${GUIDE[m.code]?.words || ""}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    });
  }
  const suggested = ROLES.find((r) => r.key === role)?.suggests;
  if (!suggested) return all;
  return suggested.map((c) => all.find((m) => m.code === c)).filter(Boolean) as CatalogueModule[];
}

/** The cheapest plan that already contains everything chosen and costs less a month than the modules one by one. */
export function cheaperPlan(switchedOn: string[], monthlyTotal: number, plans: PlanOffer[]): PlanOffer | null {
  const fits = plans.filter((p) => p.monthly < monthlyTotal && switchedOn.every((c) => p.modules.includes(c)));
  return fits.sort((a, b) => a.monthly - b.monthly)[0] || null;
}

/** Only modules with a description here are offered (older catalogue rows are left out). */
export function offered(rows: any[]): CatalogueModule[] {
  const order = Object.keys(GUIDE);
  return (rows || [])
    .filter((m) => GUIDE[m.code])
    .map((m) => ({ code: m.code, name: m.name, monthlyPrice: Number(m.monthlyPrice || 0), yearlyPrice: Number(m.yearlyPrice || 0) }))
    .sort((a, b) => order.indexOf(a.code) - order.indexOf(b.code));
}
