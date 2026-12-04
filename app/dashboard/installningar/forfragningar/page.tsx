// @map Förfrågningar settings (/dashboard/installningar/forfragningar), admin only: where booking requests from
// the public site are e-mailed, and the SMS sender for the confirmation. Listed under Företaget (menu.ts).
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import RequestSettings from "@/app/dashboard/installningar/RequestSettings";
import Subpage from "@/app/dashboard/installningar/Subpage";

export const metadata: Metadata = { title: "Inkorg" };

export default async function RequestSettingsPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.user.role !== "admin") redirect("/dashboard/installningar");
  return (
    <Subpage title="Inkorg" intro="Vart förfrågningar från hemsidan mejlas och vem SMS:en kommer från." narrow>
      <RequestSettings initial={await getSettings()} />
    </Subpage>
  );
}
