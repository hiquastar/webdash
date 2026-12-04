// @map Reads the abonnemang plans (Guld, Silver, Brons ...) from the database, in their order, for the server:
// Ny bokning's data (app/dashboard/ny/data.ts), the layout's counts, the abonnemang save (actions.ts) and
// Inställningar. The table is plans in lib/db/schema.ts. Server only.

import { asc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { plans as plansTable } from "@/lib/db/schema";
import { DEFAULT_PLANS, type PlanRow } from "@/lib/customers";

// The plan names as one Swedish list for a sentence: "varje månad, varannan månad ... eller en gång om året".
export const planNames = (plans: PlanRow[]) =>
  new Intl.ListFormat("sv", { type: "disjunction" }).format(plans.map((p) => p.name.charAt(0).toLowerCase() + p.name.slice(1)));

// fromDb false: the table could not be read, so the usual three are used and the page can say so.
// The plans for the public site and its order form: only the ones really in Inställningar > Abonnemang. When the
// table cannot be read, a customer never sees the built-in defaults: no plans at all (the pages leave the names out,
// Beställ hides Abonnemang, and app/request.ts takes no plan) until the table answers again.
export async function loadSitePlans(): Promise<PlanRow[]> {
  const { plans, fromDb } = await loadPlans();
  return fromDb ? plans : [];
}

export async function loadPlans(): Promise<{ plans: PlanRow[]; fromDb: boolean }> {
  try {
    const rows = await getDb().select().from(plansTable).orderBy(asc(plansTable.sort), asc(plansTable.name));
    return { plans: rows.map((p) => ({ name: p.name, weeks: p.interval_weeks, includes: p.includes })), fromDb: true };
  } catch {
    return { plans: DEFAULT_PLANS, fromDb: false };
  }
}
