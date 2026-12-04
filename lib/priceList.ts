// @map Reads the Prislista (rows and tabs) from the database, the same way everywhere: Ny bokning's data
// (app/dashboard/ny/data.ts), the price check on save (app/dashboard/actions.ts) and Inställningar.
// The tables are price_items and price_sections in lib/db/schema.ts. Server only.

import { asc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { priceItems, priceSections } from "@/lib/db/schema";

// The rows, sorted by their tab's place, then their own place. Each row carries its tab's "utan fönsterram".
// all: hidden rows too (Inställningar shows them, so they can be shown again). null: the read failed.
export async function loadPriceItems(all = false) {
  try {
    return await getDb()
      .select({
        id: priceItems.id, section: priceItems.section, name: priceItems.name, price_out: priceItems.price_out,
        price_in: priceItems.price_in, rut: priceItems.rut, rut_percent: priceItems.rut_percent, discount: priceItems.discount,
        active: priceItems.active, sort: priceItems.sort, frames: priceSections.frames,
      })
      .from(priceItems)
      .innerJoin(priceSections, eq(priceSections.name, priceItems.section)) // every row has a tab (foreign key)
      .where(all ? undefined : eq(priceItems.active, true))
      .orderBy(asc(priceSections.sort), asc(priceItems.sort), asc(priceItems.id));
  } catch {
    return null;
  }
}

// The tabs, in their order, for Inställningar (also the ones without rows yet). null: the read failed.
export async function loadPriceTabs() {
  try {
    return await getDb().select().from(priceSections).orderBy(asc(priceSections.sort), asc(priceSections.name));
  } catch {
    return null;
  }
}
