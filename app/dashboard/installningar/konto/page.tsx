// @map Mitt konto (/dashboard/installningar/konto): the logged in staff member's own card (AccountCard).
// Listed under Personal in the Inställningar menu (menu.ts).

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { user } from "@/lib/db/schema";
import AccountCard from "@/app/dashboard/installningar/AccountCard";
import Subpage from "@/app/dashboard/installningar/Subpage";
import { splitName } from "@/lib/customerRules";

export const metadata: Metadata = { title: "Mitt konto" };

export default async function AccountPage() {
  // The session's user is read from the table on every request, so a change made on the other phone shows here.
  const session = await getSession();
  if (!session) redirect("/login");
  const me = session.user;
  const email = me.email;
  // The personnummer is not in the session (lib/auth.ts says why), so it is read from the user row here.
  const own = await getDb().select({ personnummer: user.personnummer }).from(user).where(eq(user.id, me.id)).get();

  // The details are kept on the user row (saved by saveAccount). A name without förnamn and efternamn yet
  // (set by scripts/add-staff.mjs) is split to start from.
  const split = splitName(me.name);
  const start = {
    first_name: me.first_name || split.first,
    last_name: me.last_name || split.last,
    personnummer: own?.personnummer ?? "",
    phone: me.phone ?? "",
    address: me.address ?? "",
    postal_code: me.postal_code ?? "",
    city: me.city ?? "",
  };

  // AccountCard is its own card (the staff card), so the frame adds none.
  return (
    <Subpage title="Mitt konto" narrow card={false}>
      <AccountCard start={start} email={email} />
    </Subpage>
  );
}
