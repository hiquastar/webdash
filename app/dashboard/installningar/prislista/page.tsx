// @map Prislista (/dashboard/installningar/prislista): the window prices in tabs (PriceList), used by Ny bokning
// and abonnemang. Listed under Företaget in the Inställningar menu (menu.ts).
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { loadPriceItems, loadPriceTabs } from "@/lib/priceList";
import PriceList from "@/app/dashboard/installningar/PriceList";
import Subpage from "@/app/dashboard/installningar/Subpage";

export const metadata: Metadata = { title: "Prislista" };

export default async function PricesPage() {
  if (!(await getSession())) redirect("/login");
  // Hidden rows too (active = false), so they can be shown again.
  const [prices, tabs] = await Promise.all([loadPriceItems(true), loadPriceTabs()]);
  return (
    <Subpage title="Prislista">
      {prices && tabs ? <PriceList items={prices} tabs={tabs} /> : <p role="alert" className="text-warn">Kunde inte hämta prislistan.</p>}
    </Subpage>
  );
}
