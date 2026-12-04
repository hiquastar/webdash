// @map Företagsuppgifter (/dashboard/installningar/foretaget), admin only: the phone, e-mail, address, org.nr and
// Google link shown on the public site. Listed under Företaget (menu.ts). The form is CompanySettings.tsx.
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getCompany } from "@/lib/settings";
import CompanySettings from "@/app/dashboard/installningar/CompanySettings";
import Subpage from "@/app/dashboard/installningar/Subpage";

export const metadata: Metadata = { title: "Företagsuppgifter" };

export default async function CompanySettingsPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.user.role !== "admin") redirect("/dashboard/installningar");
  return (
    <Subpage title="Företagsuppgifter" intro="Telefon, e-post och adress som kunderna ser på hemsidan. Ändra här, så ändras det överallt." narrow>
      <CompanySettings initial={await getCompany()} />
    </Subpage>
  );
}
