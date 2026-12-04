// @map Jobb page helpers: which month to show, the calendar grid, weeks, month totals.

import type { Windows } from "@/lib/pricing";
import { addDays } from "@/lib/when";

export const DAY = 86_400_000; // one day in milliseconds
// A search param can be a string, a list or missing: only one string is accepted.
export const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

// A Klar job is income: deleted by mistake it can be, but only this many days after its day. After that the books
// are closed and it is locked (the job card shows Låst, deleteBooking refuses, the database too: drizzle/0007).
export const DONE_LOCK_DAYS = 30;
export const isLocked = (b: { status: string; starts_at: string }, today: string) =>
  b.status === "done" && keyOf(b.starts_at) < addDays(today, -DONE_LOCK_DAYS);

// One job as the job card needs it, with its customer, service and abonnemang (read by findJobs in lib/db/bookings.ts).
export type Booking = {
  id: string;
  job_no?: number | null; // the job's own number (counters in lib/db/schema.ts), "Jobb #1042"
  starts_at: string;
  price_sek: number;
  status: string;
  customers: {
    name: string;
    customer_no?: number | null;
    address: string | null;
    postal_code?: string | null;
    city?: string | null;
    phone?: string | null;
    portkod?: string | null; // Åtkomst: the customer's own door code and note, shown on the job card
    notis?: string | null;
  } | null;
  services: { name: string } | null;
  service_id?: number;
  notes?: string | null;
  windows?: Windows | null; // the windows and their prices, when booked with windows (lib/pricing.ts)
  subscription_id?: string | null; // a visit of this abonnemang
  // its terms, for Ändra abonnemang: Ingår goes along unchanged, and an ended one is not offered
  subscriptions?: { plan: string; interval_weeks: number; season: string; includes: string[]; status: string } | null;
};

// A visit of an abonnemang, or a one-time job. agreed: booked before visits were linked, at the abonnemang's price.
export const kindOf = (b: Pick<Booking, "subscription_id" | "windows">) => (b.subscription_id || b.windows?.agreed ? "abonnemang" : "engang");

// The second address line, the Swedish way: "26331" + "Höganäs" -> "263 31 Höganäs" ("" when both are missing).
export const placeLine = (c: Booking["customers"]) =>
  [c?.postal_code?.replace(/^(\d{3})(\d{2})$/, "$1 $2"), c?.city].filter(Boolean).join(" ");

// Google Maps for a customer, with postcode and ort: "Storgatan 3" alone exists in dozens of towns.
export const mapsUrl = (c: Booking["customers"]) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([c?.address, placeLine(c)].filter(Boolean).join(", "))}`;

// "2026-10-16" in Swedish time, so a job at 00:30 belongs to the right day.
const dayKey = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm" });
export const keyOf = (iso: string) => dayKey.format(new Date(iso));

export const MONTHS = ["januari", "februari", "mars", "april", "maj", "juni", "juli", "augusti", "september", "oktober", "november", "december"];
export const MONTHS_SHORT = ["jan", "feb", "mar", "apr", "maj", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];

// month is 0 to 11, like JavaScript dates.
export type Month = { year: number; month: number };

// Today and right now. Kept here so pages never call new Date() while rendering.
export function todayKey(now: Date = new Date()) {
  return dayKey.format(now);
}
export function nowIso(now: Date = new Date()) {
  return now.toISOString();
}

// "?m=2026-10" in the address bar. Anything else falls back to this month.
export function parseMonth(value: string | undefined, today: string): Month {
  const match = /^(\d{4})-(\d{2})$/.exec(value ?? "");
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    if (year >= 2000 && year <= 2100 && month >= 0 && month <= 11) return { year, month };
  }
  const [year, month] = today.split("-").map(Number);
  return { year, month: month - 1 };
}

export const monthParam = (m: Month) => `${m.year}-${String(m.month + 1).padStart(2, "0")}`;
export const dateKey = (m: Month, day: number) => `${monthParam(m)}-${String(day).padStart(2, "0")}`;
export const daysInMonth = (m: Month) => new Date(Date.UTC(m.year, m.month + 1, 0)).getUTCDate();
export const monthTitle = (m: Month) => `${MONTHS[m.month][0].toUpperCase()}${MONTHS[m.month].slice(1)} ${m.year}`;

export function shiftMonth(m: Month, by: number): Month {
  const d = new Date(Date.UTC(m.year, m.month + by, 1));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() };
}

// What to fetch: one extra day on each side, then keyOf() decides the Swedish day.
// Safer than guessing the time zone offset, which changes with summer time.
export function monthWindow(m: Month) {
  return {
    from: new Date(Date.UTC(m.year, m.month, 0)).toISOString(),
    to: new Date(Date.UTC(m.year, m.month + 1, 2)).toISOString(),
  };
}

// A job that has passed but nobody marked as done or cancelled.
export const isOpen = (b: Booking) => b.status === "confirmed" || b.status === "in_progress";

export type CalendarDay = { day: number; key: string; jobs: number; late: boolean; past: boolean; today: boolean };

// The month grid. lead = empty cells before day 1, because weeks start on Monday.
export function calendar(m: Month, bookings: Booking[], today: string) {
  const lead = (new Date(Date.UTC(m.year, m.month, 1)).getUTCDay() + 6) % 7;
  // Each booking's Swedish day, worked out once. keyOf is slow-ish (time zone formatting),
  // so we do not want to run it again for every day of the month.
  const byDay = new Map<string, Booking[]>();
  for (const b of bookings) {
    const k = keyOf(b.starts_at);
    const list = byDay.get(k);
    if (list) list.push(b);
    else byDay.set(k, [b]);
  }
  const days: CalendarDay[] = Array.from({ length: daysInMonth(m) }, (_, i) => {
    const key = dateKey(m, i + 1);
    const own = byDay.get(key) ?? [];
    return {
      day: i + 1,
      key,
      jobs: own.filter((b) => b.status !== "cancelled").length,
      late: key < today && own.some(isOpen),
      past: key < today,
      today: key === today,
    };
  });
  return { lead, days };
}

// ISO week number, the one Swedish calendars use (vecka 42).
export function isoWeek(key: string) {
  const [y, mo, d] = key.split("-").map(Number);
  const t = new Date(Date.UTC(y, mo - 1, d));
  t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7) + 3); // the Thursday of this week
  const jan4 = new Date(Date.UTC(t.getUTCFullYear(), 0, 4));
  return 1 + Math.round(((t.getTime() - jan4.getTime()) / 86400000 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7);
}

export type Group = { title: string; sub: string; jobs: Booking[] };

export function groupByWeek(bookings: Booking[], m: Month): Group[] {
  const weeks = new Map<number, Booking[]>();
  for (const b of bookings) {
    const w = isoWeek(keyOf(b.starts_at));
    weeks.set(w, [...(weeks.get(w) ?? []), b]);
  }
  return [...weeks.entries()].map(([w, jobs]) => {
    const first = Number(keyOf(jobs[0].starts_at).slice(8));
    const last = Number(keyOf(jobs[jobs.length - 1].starts_at).slice(8));
    return { title: `Vecka ${w}`, sub: `${first}–${last} ${MONTHS_SHORT[m.month]}`, jobs };
  });
}

// What a job brings the company: what the customer pays plus the RUT/ROT that Skatteverket pays (
// Intäkt is the real turnover). price_sek is after the deduction, windows.rutSek is the deduction.
export const income = (b: { price_sek: number; windows?: Windows | null }) => b.price_sek + (b.windows?.rutSek ?? 0);

// Totals for one list of jobs. Cancelled jobs never count as work or money.
export function totals(bookings: Booking[], today: string) {
  const live = bookings.filter((b) => b.status !== "cancelled");
  const done = bookings.filter((b) => b.status === "done");
  const booked = bookings.filter((b) => b.status === "confirmed" && keyOf(b.starts_at) >= today);
  return {
    jobs: live.length,
    done: done.length,
    cancelled: bookings.length - live.length,
    revenue: done.reduce((sum, b) => sum + income(b), 0),
    booked: booked.reduce((sum, b) => sum + income(b), 0),
    value: live.reduce((sum, b) => sum + income(b), 0),
  };
}

// Search results: newest month first, "Oktober 2026", "September 2026"...
export function groupByMonth(bookings: Booking[]): Group[] {
  const months = new Map<string, Booking[]>();
  for (const b of bookings) {
    const key = keyOf(b.starts_at).slice(0, 7); // "2026-10"
    months.set(key, [...(months.get(key) ?? []), b]);
  }
  return [...months.entries()].map(([key, jobs]) => {
    const [year, month] = key.split("-").map(Number);
    return { title: monthTitle({ year, month: month - 1 }), sub: "", jobs };
  });
}

// Text from a search box, kept short and plain: no commas, brackets or wildcards (% and * would match everything
// in a LIKE search).
export function cleanSearch(value: string | undefined) {
  return (value ?? "").replace(/[,()%*\\:"]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
}
