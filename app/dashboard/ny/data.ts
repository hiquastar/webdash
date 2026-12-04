// @map Loads what the Ny bokning panel needs: customers (with kundnummer), known streets and services.
// Called by app/dashboard/layout.tsx, which owns the panel.

import { asc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { services as servicesTable } from "@/lib/db/schema";
import { knownStreets } from "@/lib/places";
import { feeFor } from "@/lib/pricing";
import { travelZone } from "@/lib/travel";
import { loadPriceItems } from "@/lib/priceList";
import { loadPlanList } from "@/app/dashboard/data";
import { lookupOrt, lookupPostcode } from "@/lib/postnummer";
import { placeLine } from "@/lib/jobs";

type FormCustomer = {
  id: string;
  name: string;
  customer_no: number | null;
  address: string | null;
  postal_code: string | null;
  city: string | null;
};

// customers: the layout already asks for every customer (for its sidebar), so it hands that same list in and we
// do not ask twice.
export async function loadBookingFormData(customers: Promise<FormCustomer[] | null>) {
  // No login check here: proxy.ts sends a visitor without a session to /login before the dashboard is drawn.
  const db = getDb();

  const [rows, services, prices, planList] = await Promise.all([
    customers,
    // Only active services: today just Fönsterputs, so the form shows no choice. [] if it cannot be read.
    db
      .select({ id: servicesTable.id, name: servicesTable.name, price_sek: servicesTable.price_sek })
      .from(servicesTable)
      .where(eq(servicesTable.active, true))
      .orderBy(asc(servicesTable.id))
      .catch(() => []),
    // The window price list in its tab order (lib/priceList.ts). If it cannot be read: no window picker.
    loadPriceItems(),
    // The abonnemang plans (Inställningar), for the plan buttons in Ny bokning and the abonnemang forms.
    loadPlanList(), // the same read as the sidebar's plan counts (app/dashboard/data.ts)
  ]);
  return {
    // Only what the customer list needs goes to the browser, the addresses become the street list below.
    // null (the ask failed) is kept, so the form can say so instead of showing an empty list.
    // travel: the Resa row of the customer's zone (lib/travel.ts), chosen when the customer is picked. Outside
    // Skåne: the farthest zone. Unknown place: no fee (the fee is only added when we know).
    // place: "Storgatan 3, 252 20 Helsingborg" for the customer card, so staff see they picked the right one.
    customers:
      rows?.map(({ id, name, customer_no, address, postal_code, city }) => {
        const where = lookupPostcode(postal_code) ?? lookupOrt(city);
        const place = [address, placeLine({ name, address, postal_code, city })].filter(Boolean).join(", ");
        return { id, name, customer_no, place, travel: where ? feeFor(prices ?? [], travelZone(where) ?? 3) : null };
      }) ?? null,
    streets: knownStreets(rows ?? []),
    services,
    priceItems: prices ?? [],
    plans: planList.plans,
  };
}
