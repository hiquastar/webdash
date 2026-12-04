// @map Booking reads shared by the pages and actions: jobs with their customer, service and abonnemang (the shape the
// job card needs, lib/jobs.ts Booking), and the per-month counts (revenue and jobs per Swedish month). Server only.
import { and, eq, gte, lt, ne, type SQL } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { bookings } from "@/lib/db/schema";
import { income, keyOf, type Booking } from "@/lib/jobs";

// The fields of a job as the job card needs them (Översikt and Jobb open the same JobSheet), in one place.
const JOB = {
  columns: { id: true, job_no: true, starts_at: true, price_sek: true, status: true, notes: true, service_id: true, windows: true, subscription_id: true },
  with: {
    subscriptions: { columns: { plan: true, interval_weeks: true, season: true, includes: true, status: true } },
    customers: { columns: { name: true, customer_no: true, address: true, postal_code: true, city: true, phone: true, portkod: true, notis: true } },
    services: { columns: { name: true } },
  },
} as const;

// Jobs that match `where`, oldest first unless told otherwise. Throws when the database cannot be read.
export async function findJobs(where: SQL | undefined, opts: { newestFirst?: boolean; limit?: number } = {}): Promise<Booking[]> {
  return getDb().query.bookings.findMany({
    ...JOB,
    where,
    orderBy: (b, { asc, desc }) => [opts.newestFirst ? desc(b.starts_at) : asc(b.starts_at)],
    limit: opts.limit,
  });
}

// Times are UTC in the database, months are Swedish: summed here with keyOf(), because SQLite has no time zones.
// shortcut: reads every row of the period; fine for a few thousand jobs a year, add a Swedish-month column if slow.

// Revenue per Swedish month ("2026-10") of the finished jobs from `from` on, for the Intäkt card on Översikt.
export async function revenuePerMonth(from: string) {
  const rows = await getDb()
    .select({ starts_at: bookings.starts_at, price_sek: bookings.price_sek, windows: bookings.windows })
    .from(bookings)
    .where(and(eq(bookings.status, "done"), gte(bookings.starts_at, from)));
  const total = new Map<string, number>();
  for (const r of rows) {
    const month = keyOf(r.starts_at).slice(0, 7);
    total.set(month, (total.get(month) ?? 0) + income(r)); // with RUT/ROT: the real turnover
  }
  return [...total].sort(([a], [b]) => a.localeCompare(b)).map(([month, sum]) => ({ month, total: sum }));
}

// Jobs per month (1 to 12) in one Swedish year, cancelled ones not counted (the calendar's rule), for the year bars on Jobb.
// from / to: the year's start and the next year's start as UTC times (monthWindow in lib/jobs.ts gives them).
export async function jobsPerMonth(year: number, from: string, to: string) {
  const rows = await getDb()
    .select({ starts_at: bookings.starts_at })
    .from(bookings)
    .where(and(ne(bookings.status, "cancelled"), gte(bookings.starts_at, from), lt(bookings.starts_at, to)));
  const jobs = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, jobs: 0 }));
  for (const r of rows) {
    const key = keyOf(r.starts_at);
    if (key.startsWith(String(year))) jobs[Number(key.slice(5, 7)) - 1].jobs++;
  }
  return jobs;
}
