// A copy of the website's src/lib/setupGuide.ts: change both together.
// The setup assistant: one question at a time about the work people do, then the modules that work needs.
// It follows fixed rules, so it gives the same answer for the same replies, needs no AI key, and works before sign-up.
// Prices, plans and what each module depends on are passed in from the server; nothing here invents them.
import { CatalogueModule, withNeeds } from "./moduleFinder";

/** Who does a job: someone who will sign in, someone whose work another person records, or nobody. */
export type Answer = "signs_in" | "recorded" | "no";

export interface Question {
  id: string;
  ask: string;
  hint?: string;
  modules: string[];
  /** "job": somebody does it, so ask whether they will use the system. "need": a plain yes or no. */
  kind: "job" | "need";
  job?: string;
  /** Said with the recommendation: why the module is there. */
  because: string;
}

export const QUESTIONS: Question[] = [
  { id: "till", kind: "job", job: "Sells at the counter", modules: ["pos"], ask: "Does anyone sell to customers at a counter or till?", hint: "Cashiers, shop attendants, waiters taking payment.", because: "someone sells at a counter" },
  { id: "stock", kind: "job", job: "Looks after stock", modules: ["supply_chain"], ask: "Does anyone look after stock or a store room?", hint: "Receiving goods, counting, moving stock between places.", because: "someone looks after stock" },
  { id: "buying", kind: "job", job: "Buys from suppliers", modules: ["supply_chain"], ask: "Does anyone buy goods or materials from suppliers?", because: "someone buys from suppliers" },
  { id: "approvals", kind: "need", modules: ["procurement_pro"], ask: "Must a purchase be approved before it is ordered, or do you compare suppliers' quotes?", because: "purchases need approval or comparison" },
  { id: "invoicing", kind: "job", job: "Quotes, invoices and follows up payment", modules: ["sales"], ask: "Does anyone send quotations or invoices, or follow up customers who owe you?", because: "you quote, invoice or collect from customers" },
  { id: "leads", kind: "job", job: "Follows up new customers", modules: ["crm_sales_pro"], ask: "Does anyone chase possible new customers and follow them up over time?", because: "someone follows up new business" },
  { id: "books", kind: "job", job: "Keeps the accounts", modules: ["finance"], ask: "Does anyone keep your accounts: expenses, bank, profit and loss?", hint: "Your own bookkeeper or accountant, or the owner.", because: "someone keeps the accounts" },
  { id: "tax", kind: "job", job: "Prepares tax returns", modules: ["tax"], ask: "Does anyone prepare VAT or other tax returns?", because: "you prepare tax returns" },
  { id: "cash", kind: "job", job: "Manages cash and loans", modules: ["treasury"], ask: "Does anyone forecast cash, run batches of payments, or manage loans or foreign currency?", because: "someone manages cash, loans or currency" },
  { id: "making", kind: "job", job: "Makes the products", modules: ["manufacturing"], ask: "Do your people make or assemble products from materials or ingredients?", hint: "A factory, bakery, kitchen or workshop.", because: "you make products" },
  { id: "projects", kind: "job", job: "Runs projects or jobs", modules: ["project_operations"], ask: "Does anyone run projects or customer jobs that need their own budget and costs?", because: "you work in projects or jobs" },
  { id: "assets", kind: "need", modules: ["fixed_assets"], ask: "Do you own vehicles, machines or equipment you need on a register?", because: "you own equipment or vehicles to track" },
  { id: "hr", kind: "job", job: "Looks after staff records", modules: ["human_resources"], ask: "Does anyone keep staff records, contracts, leave or attendance?", because: "someone looks after staff matters" },
  { id: "payroll", kind: "need", modules: ["payroll"], ask: "Should the system work out your employees' pay and payslips?", hint: "People who never sign in can still be on the payroll.", because: "you want the system to run pay" },
  { id: "selfservice", kind: "need", modules: ["hr_self_service"], ask: "Should staff see their own payslips and ask for leave online?", because: "staff will serve themselves" },
];

export interface Replies {
  answers: Record<string, Answer>;
  /** what the business calls the person, by question id (optional) */
  titles: Record<string, string>;
  totalPeople: number;
  signIns: number;
  branches: number;
}

export interface PlanOption { code: string; name: string; modules: string[]; monthly: number; yearly: number; users: number; branches: number }

export interface Recommendation {
  needed: string[];
  /** the plan to start on, or null to pay for the chosen modules one by one */
  plan: PlanOption | null;
  /** the modules to pick when there is no plan */
  pick: string[];
  items: { code: string; name: string; why: string }[];
  monthly: number;
  yearly: number;
  people: { job: string; title: string; signsIn: boolean }[];
  notInSystem: number;
  warnings: string[];
}

export function recommend(replies: Replies, modules: CatalogueModule[], needs: Record<string, string[]>, plans: PlanOption[]): Recommendation {
  const byCode = Object.fromEntries(modules.map((m) => [m.code, m])) as Record<string, CatalogueModule>;
  const yes = QUESTIONS.filter((q) => (replies.answers[q.id] || "no") !== "no");
  const pick = [...new Set(yes.flatMap((q) => q.modules))].filter((c) => byCode[c]);
  const needed = withNeeds(pick, needs).filter((c) => byCode[c]);
  const items = needed.map((code) => {
    const reasons = yes.filter((q) => q.modules.includes(code)).map((q) => q.because);
    const neededBy = needed.filter((c) => c !== code && (needs[c] || []).includes(code)).map((c) => byCode[c].name);
    return { code, name: byCode[code].name, why: reasons.length ? `Because ${reasons.join(" and ")}.` : `Needed by ${neededBy.join(" and ")}.` };
  });
  const oneByOne = needed.reduce((n, c) => n + byCode[c].monthlyPrice, 0);
  const oneByOneYear = needed.reduce((n, c) => n + byCode[c].yearlyPrice, 0);
  // a plan is suggested only when it holds everything needed and costs no more than the modules one by one
  const plan = needed.length
    ? plans.filter((p) => needed.every((c) => p.modules.includes(c)) && p.monthly <= oneByOne).sort((a, b) => a.monthly - b.monthly)[0] || null
    : null;
  const warnings: string[] = [];
  const users = plan?.users || plans[0]?.users || 0;
  const places = plan?.branches || plans[0]?.branches || 0;
  if (users && replies.signIns > users) warnings.push(`You expect ${replies.signIns} people to sign in. A new business starts with ${users}, so check the bigger tiers on the pricing page before you add the others.`);
  if (places && replies.branches > places) warnings.push(`You have ${replies.branches} places. A new business starts with ${places}, so check the bigger tiers on the pricing page.`);
  return {
    needed, plan, pick, items,
    monthly: plan ? plan.monthly : oneByOne,
    yearly: plan ? plan.yearly : oneByOneYear,
    people: QUESTIONS.filter((q) => q.kind === "job" && (replies.answers[q.id] || "no") !== "no")
      .map((q) => ({ job: q.job!, title: (replies.titles[q.id] || "").trim(), signsIn: replies.answers[q.id] === "signs_in" })),
    notInSystem: Math.max(0, replies.totalPeople - replies.signIns),
    warnings,
  };
}
