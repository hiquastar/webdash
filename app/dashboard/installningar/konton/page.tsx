// @map Konton (/dashboard/installningar/konton): who can log in (Konton), only for an admin. Listed under Personal
// in the Inställningar menu (menu.ts) for admins; the actions in ../actions.ts check the role again.
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { asc } from "drizzle-orm";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { user } from "@/lib/db/schema";
import Konton, { type AccountRow } from "@/app/dashboard/installningar/Konton";
import Subpage from "@/app/dashboard/installningar/Subpage";

export const metadata: Metadata = { title: "Konton" };

export default async function AccountsPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  // Staff never see the list: back to the settings list (the link is not in their menu either).
  if (session.user.role !== "admin") redirect("/dashboard/installningar");
  const accounts = await loadAccounts(session.user.id);
  return (
    <Subpage
      title="Konton"
      intro="Vem som kan logga in. Bara admin ser sidan."
    >
      {accounts ? <Konton rows={accounts} /> : <p role="alert" className="text-warn">Kunde inte hämta kontona.</p>}
    </Subpage>
  );
}

// Everyone who can log in, by name. null: it could not be read.
async function loadAccounts(meId: string): Promise<AccountRow[] | null> {
  try {
    const rows = await getDb()
      .select({ id: user.id, name: user.name, email: user.email, role: user.role, banned: user.banned })
      .from(user)
      .orderBy(asc(user.name));
    return rows.map((r) => ({ id: r.id, name: r.name, email: r.email, role: r.role, blocked: !!r.banned, me: r.id === meId }));
  } catch {
    return null;
  }
}
