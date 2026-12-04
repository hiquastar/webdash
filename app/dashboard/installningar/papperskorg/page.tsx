// @map Papperskorg (/dashboard/installningar/papperskorg): jobs removed with Ta bort, to put back (Papperskorg).
// Listed under Kontroll in the Inställningar menu (menu.ts), next to the Ändringslogg.
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { desc, inArray } from "drizzle-orm";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { customers, trash } from "@/lib/db/schema";
import { STATUS, isStatus } from "@/lib/status";
import { actorName } from "@/lib/audit";
import Papperskorg, { type TrashRow } from "@/app/dashboard/installningar/Papperskorg";
import Subpage from "@/app/dashboard/installningar/Subpage";

export const metadata: Metadata = { title: "Papperskorg" };

export default async function TrashPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const removed = await loadTrash();
  return (
    <Subpage title="Papperskorg" intro="Borttagna jobb. Töms automatiskt efter 90 dagar.">
      {removed ? <Papperskorg rows={removed} admin={session.user.role === "admin"} /> : <p role="alert" className="text-warn">Kunde inte hämta papperskorgen.</p>}
    </Subpage>
  );
}

// The newest 50 jobs in the Papperskorg, in words for the list. null: it could not be read.
const at = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
async function loadTrash(): Promise<TrashRow[] | null> {
  try {
    const db = getDb();
    const items = await db.select().from(trash).orderBy(desc(trash.deleted_at)).limit(50);
    // The customer's name: from the customer table, or the copy when the customer went with the job.
    const ids = [...new Set(items.map((t) => t.booking.customer_id))];
    const names = new Map(
      ids.length ? (await db.select({ id: customers.id, name: customers.name }).from(customers).where(inArray(customers.id, ids))).map((c) => [c.id, c.name]) : [],
    );
    return items.map((t) => ({
      id: t.id,
      who: names.get(t.booking.customer_id) ?? t.customer?.name ?? "Okänd kund",
      when: at.format(new Date(t.booking.starts_at)),
      price: t.booking.price_sek,
      status: isStatus(t.booking.status) ? STATUS[t.booking.status].label : t.booking.status,
      // "av Anna", not the whole e-mail: it would not fit on a phone.
      deleted: `${at.format(new Date(t.deleted_at))}${t.deleted_by ? ` av ${actorName(t.deleted_by)}` : ""}`,
    }));
  } catch {
    return null;
  }
}
