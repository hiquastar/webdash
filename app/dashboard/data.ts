// @map The reads that several parts of one dashboard page need: every customer with their abonnemang, the
// bookings of the last 400 days, and the abonnemang plans. Used by app/dashboard/layout.tsx (sidebar counts,
// Ny bokning), app/dashboard/kunder/page.tsx, app/dashboard/ny/data.ts and the Förfrågningar tab on Jobb. Server only.
// cache(): within one request each read runs once, however many parts ask (the layout and the Kunder page
// used to read the same customers and bookings twice after every save on Kunder).

import { cache } from "react";
import { getDb } from "@/lib/db";
import { loadPlans } from "@/lib/plans";
import type { BookingRow, CustomerRow, Subscription } from "@/lib/customers";
import { DAY } from "@/lib/jobs";
import { desc, eq } from "drizzle-orm";
import { bookingRequests } from "@/lib/db/schema";
import { pickedOf } from "@/lib/pricing";
import type { RequestRow } from "@/components/dashboard/RequestList";

// Every customer with their abonnemang, by name (the "Välj kund" list).
// null: the read failed, so counts are hidden instead of showing a wrong 0.
export const loadCustomers = cache(async (): Promise<CustomerRow[] | null> => {
  try {
    const rows = await getDb().query.customers.findMany({
      columns: {
        id: true, customer_no: true, name: true, first_name: true, last_name: true, phone: true, email: true, address: true,
        postal_code: true, city: true, portkod: true, notis: true, staff_note: true, personnummer: true,
      },
      with: {
        subscriptions: {
          columns: { plan: true, interval_weeks: true, price_sek: true, includes: true, season: true, status: true, started_on: true, cancelled_on: true, windows: true, paused_on: true },
        },
      },
      orderBy: (c, { asc }) => [asc(c.name), asc(c.id)],
    });
    // status is plain text in the table; the check in lib/db/schema.ts allows only the three the type names.
    return rows.map((r) => ({ ...r, subscriptions: (r.subscriptions as Subscription | undefined) ?? null }));
  } catch {
    return null;
  }
});

// Bookings from 400 days back and every one ahead: who is late, who is a one off customer, last and next visit.
export const loadRecentBookings = cache(async (): Promise<BookingRow[] | null> => {
  const since = new Date(Date.now() - 400 * DAY).toISOString();
  try {
    return await getDb().query.bookings.findMany({
      columns: { id: true, customer_id: true, starts_at: true, price_sek: true, status: true, windows: true },
      with: { services: { columns: { name: true } } },
      where: (b, { gte }) => gte(b.starts_at, since),
    });
  } catch {
    return null;
  }
});

// The abonnemang plans in their order (Inställningar), or the usual three when they cannot be read.
export const loadPlanList = cache(() => loadPlans());

// The open requests, each with the customer it belongs to when one exists already (same personnummer, else the
// same phone): Bekräfta then books on that customer instead of making a second one. null: could not be read.
export const loadRequests = cache(async (): Promise<RequestRow[] | null> => {
  try {
    const db = getDb();
    // The customers are already read for this request by the layout (cached), so no second query.
    const [open, known] = await Promise.all([
      db.select().from(bookingRequests).where(eq(bookingRequests.status, "open")).orderBy(desc(bookingRequests.created_at)),
      loadCustomers().then((c) => c ?? []),
    ]);
    return open.map((r) => {
      const customerId = (known.find((c) => c.personnummer === r.personnummer) ?? known.find((c) => c.phone === r.phone))?.id;
      return {
        id: r.id,
        created_at: r.created_at,
        name: `${r.first_name} ${r.last_name}`,
        place: `${r.address}, ${r.postal_code.replace(/^(\d{3})(\d{2})$/, "$1 $2")} ${r.city}`,
        phone: r.phone,
        email: r.email,
        plan: r.plan,
        price: r.price_sek,
        lines: r.windows.lines,
        message: r.message,
        known: !!customerId,
        preset: {
          id: r.id,
          customerId,
          fields: {
            first_name: r.first_name, last_name: r.last_name, personnummer: r.personnummer, phone: r.phone,
            email: r.email, address: r.address, postal_code: r.postal_code, city: r.city,
          },
          picked: pickedOf(r.windows),
          plan: r.plan,
        },
      };
    });
  } catch {
    return null;
  }
});
