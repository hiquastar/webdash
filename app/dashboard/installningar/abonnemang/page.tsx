// @map Abonnemang (/dashboard/installningar/abonnemang): the plans to pick in Ny bokning and on Kunder (PlanList),
// with how many customers have each. Listed under Företaget in the Inställningar menu (menu.ts).
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { count, ne } from "drizzle-orm";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { subscriptions } from "@/lib/db/schema";
import { loadPlans } from "@/lib/plans";
import PlanList from "@/app/dashboard/installningar/PlanList";
import Subpage from "@/app/dashboard/installningar/Subpage";

export const metadata: Metadata = { title: "Abonnemang" };

export default async function PlansPage() {
  if (!(await getSession())) redirect("/login");
  // How many customers have each plan (abonnemang not ended), counted by the database.
  const [plans, perPlan] = await Promise.all([
    loadPlans(),
    getDb()
      .select({ plan: subscriptions.plan, n: count() })
      .from(subscriptions)
      .where(ne(subscriptions.status, "cancelled"))
      .groupBy(subscriptions.plan)
      .catch(() => null),
  ]);
  const counts: Record<string, number> = Object.fromEntries((perPlan ?? []).map((p) => [p.plan, p.n]));
  return (
    <Subpage title="Abonnemang" intro="Hur ofta och vad som ingår.">
      {/* The counts too: without them a plan in use could look free to remove. */}
      {plans.fromDb && perPlan ? <PlanList plans={plans.plans} counts={counts} /> : <p role="alert" className="text-warn">Kunde inte hämta planerna.</p>}
    </Subpage>
  );
}
