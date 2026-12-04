// @map The numbers behind the Kunder page: each customer's kind (Abonnemang or Engång), state,
// next visit, history, RUT used this year, and the abonnemang money per month.
// Pure functions: the page fetches the rows, this file only counts. Easy to test.

import { DAY, keyOf } from "@/lib/jobs";
import { workingDay } from "@/lib/when";
import type { Windows } from "@/lib/pricing";
import { splitName } from "@/lib/customerRules";

// One abonnemang plan: its name, how often (weeks), and what it includes from the start.
// Staff edit them in Inställningar (the plans table); lib/plans.ts reads them.
export type PlanRow = { name: string; weeks: number; includes: string[] };
export type Plan = string;
// The plans when they cannot be read from the database: the app still works with these.
export const DEFAULT_PLANS: PlanRow[] = [
  { name: "Guld", weeks: 6, includes: ["Utsida", "Invändig puts", "Karmar"] },
  { name: "Silver", weeks: 8, includes: ["Utsida", "Invändig puts"] },
  { name: "Brons", weeks: 12, includes: ["Utsida"] },
];
export const findPlan = (plans: PlanRow[], name: string) => plans.find((p) => p.name === name);

// What an abonnemang can include: the usual four, and anything a plan includes (Inställningar can add more).
// One list for the form (KundDetail) and the server check (actions.ts).
const INCLUDES = ["Utsida", "Invändig puts", "Karmar", "Inglasad balkong"];
export const includesOf = (plans: PlanRow[]) => [...new Set([...INCLUDES, ...plans.flatMap((p) => p.includes)])];

// One plan from the Inställningar form (PlanList), checked on the server (savePlan). The same limits as the
// plans table (lib/db/schema.ts). key: the saved name ("" for a new plan). A string is the message to show.
export function parsePlan(form: FormData): (PlanRow & { key: string }) | string {
  const key = String(form.get("key") ?? "");
  const name = String(form.get("name") ?? "").trim();
  if (!name || name.length > 30) return "Planens namn ska vara 1 till 30 tecken.";
  const weeks = Number(form.get("interval_weeks"));
  if (!Number.isInteger(weeks) || weeks < 1 || weeks > 52) return "Intervallet ska vara 1 till 52 veckor.";
  const includes = [...new Set(form.getAll("includes").map((v) => String(v).trim()).filter(Boolean))];
  if (includes.some((i) => i.length > 30)) return "Det som ingår får vara högst 30 tecken.";
  if (includes.length > 10) return "Högst 10 saker kan ingå.";
  return { key, name, weeks, includes };
}

// The months (1-12) each season is cleaned in (Helår, or Säsong april to oktober).
// Outside its season an abonnemang is never late, and no visit is planned. Change the months here and nowhere else.
// The database only allows these two names (subscriptions_season in lib/db/schema.ts).
export const SEASONS = {
  Helår: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  Säsong: [4, 5, 6, 7, 8, 9, 10],
} as const;
export type Season = keyof typeof SEASONS;
export const isSeason = (v: string): v is Season => Object.hasOwn(SEASONS, v);

// An abonnemang's terms as a form sent them: every 1 to 52 weeks (the database checks it too), Helår or Säsong.
export const termsProblem = (weeks: number, season: string) =>
  !Number.isInteger(weeks) || weeks < 1 || weeks > 52 ? "Intervallet ska vara 1 till 52 veckor." : !isSeason(season) ? "Välj Helår eller Säsong." : null;
const seasonOf = (season: string): Season => (isSeason(season) ? season : "Helår"); // unknown counts as Helår
// The small line under each choice in the forms.
export const SEASON_TEXT: Record<Season, string> = { Helår: "januari till december", Säsong: "april till oktober" };
// Weeks of cleaning in a year: 52, or april 1 to oktober 31 (214 days, about 30 weeks).
const seasonWeeks = (season: string) => (seasonOf(season) === "Säsong" ? 30 : 52);
// today is "2026-10-18".
const inSeason = (season: string, today: string) =>
  (SEASONS[seasonOf(season)] as readonly number[]).includes(Number(today.slice(5, 7)));

// About how many visits a year: "6" when it is close to a whole number, else "6–7" (never rounded the wrong way).
export function visitsPerYear(weeks: number, season: string) {
  const exact = seasonWeeks(season) / weeks;
  return Math.abs(exact - Math.round(exact)) < 0.25 ? String(Math.round(exact)) : `${Math.floor(exact)}–${Math.ceil(exact)}`;
}

// The days of the next `count` visits after the one on firstDay, as planVisits (app/dashboard/actions.ts) books
// them: counted on from the planned days, only the saved day moved past a red day, never a day that has passed
// (after a pause), and never out of a Säsong (alla helgons dag, Saturday 31 Oct, would move to 2 November:
// that visit is skipped, the next is next spring's). today is "2026-10-20".
export function visitDays(firstDay: string, weeks: number, season: string, count: number, today: string) {
  const days: string[] = [];
  let day = firstDay;
  while (days.length < count) {
    day = plannedDay(day, weeks, season);
    const real = workingDay(day);
    // A visit a red day pushed to 3 days or less before the next one (weekly: långfredag to Tuesday, then
    // Friday again) is skipped: two visits in one half week is a visit too many.
    const tooClose = real !== day && Date.parse(workingDay(plannedDay(day, weeks, season))) - Date.parse(real) <= 3 * DAY;
    if (real > today && inSeason(season, real) && !tooClose) days.push(real);
  }
  return days;
}

// The planned day of the next visit: the interval later, and a day outside the season moves to the season's
// first day with the customer's own weekday (Säsong: the first Tuesday of April for a Tuesday customer), so the
// spring start is spread over the week instead of piling up on one Monday. day is "2026-10-20".
// A red day is not moved here: planVisits (app/dashboard/actions.ts) moves only the day it saves (workingDay),
// and counts on from this planned day, so one visit moved past a red day does not move every visit after it.
function plannedDay(day: string, weeks: number, season: string) {
  const [y, m, d] = day.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + weeks * 7));
  const months = SEASONS[seasonOf(season)] as readonly number[];
  if (months.includes(next.getUTCMonth() + 1)) return next.toISOString().slice(0, 10);
  // After the season (November, December): next year's start. Before it (January to March): this year's.
  const first = months[0];
  const year = next.getUTCMonth() + 1 > first ? next.getUTCFullYear() + 1 : next.getUTCFullYear();
  const start = new Date(Date.UTC(year, first - 1, 1));
  start.setUTCDate(1 + ((7 + next.getUTCDay() - start.getUTCDay()) % 7)); // the first day with that weekday
  return start.toISOString().slice(0, 10);
}

// RUT and ROT together: at most 75 000 kr per person and year, ROT at most 50 000 of it (Skatteverket, 2026).
// Done jobs save RUT and ROT in one sum (windows.rutSek), so the card counts them against the shared cap.
export const RUT_MAX = 75_000;

export type Subscription = {
  plan: Plan;
  interval_weeks: number;
  price_sek: number;
  includes: string[];
  season: string;
  status: "active" | "paused" | "cancelled";
  started_on: string;
  cancelled_on: string | null;
  windows?: Windows | null; // the windows of one visit; only the Kunder page asks for it
  paused_on?: string | null; // the day it was paused; only the Kunder page asks for it
};

export type CustomerRow = {
  id: string;
  customer_no: number | null;
  name: string;
  first_name?: string | null;
  last_name?: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  postal_code: string | null;
  city: string | null;
  portkod: string | null;
  notis: string | null;
  staff_note?: string | null; // Anteckning: the staff's own note; only the Kunder page asks for it
  personnummer?: string | null; // only the Kunder page asks for it (for the edit form), 12 digits
  subscriptions: Subscription | Subscription[] | null; // one row or a list (one abonnemang per customer): we take the first
};

export type BookingRow = {
  id: string;
  customer_id: string;
  starts_at: string;
  price_sek: number;
  status: string;
  services: { name: string } | null;
  windows?: Windows | null; // booked with windows: holds the real RUT amount (rutSek)
};

// What the list and the detail panel show for one customer.
type State = "Aktiv" | "Försenad" | "Pausad" | "Uppsagd" | "Engång" | "Inaktiv";
export type Customer = {
  id: string;
  no: number | null;
  name: string;
  // For the edit form. Saved ones, or for an old customer a suggestion (last word = efternamn) to check.
  firstName: string;
  lastName: string;
  initials: string;
  phone: string;
  email: string;
  address: string;
  postal: string; // "254 39"
  city: string;
  portkod: string; // Åtkomst: the customer's own (later from the website and Mina sidor)
  notis: string;
  note: string; // Anteckning: the staff's own, the customer never sees it
  personnummer: string; // "19121212-1212", or "" when unknown
  sub: Subscription | null;
  state: State;
  next: string | null; // "2026-11-28", the next booked visit
  since: string | null; // the first visit, "2025-03-12"
  rutUsed: number; // kr this year, done visits
  // id: the booking, so a line opens that job (KundDetail).
  history: { id: string; day: string; text: string }[]; // newest first, at most 6
  coming: { id: string; day: string; text: string }[]; // the booked visits after today, latest first (shown above history)
  // The done visits in the fetched bookings (about the last year): how many, the latest one, and the average
  // price. The Engång card on Kunder shows them.
  visits: number;
  lastVisit: { day: string; price: number; windows: Windows | null } | null;
  avgPrice: number | null;
};

// "Anna Svensson" -> "AS", a user name "anna.berg" -> "AB". One rule for every round avatar (Kunder, the
// sidebar, Konto, Ändringslogg), so the same person never gets two different letters. Not split on "-":
// "Anna-Karin Svensson" stays "AS".
export const initialsOf = (name: string, fallback = "?") =>
  name
    .split(/[\s._]+/)
    // The first letter of each word, not a bracket or a quote: "Anna (Kalle)" -> "AK", not "A(".
    .map((p) => p.match(/\p{L}/u)?.[0]?.toUpperCase())
    .filter(Boolean)
    .slice(0, 2)
    .join("") || fallback;

const postal = (p: string | null) => {
  const d = (p ?? "").replace(/\s/g, "");
  return d.length === 5 ? `${d.slice(0, 3)} ${d.slice(3)}` : d;
};

// Bookings sorted into one list per customer, in one pass. Callers hand describe() only that
// customer's list, so describe() does not walk every booking once per customer.
export function groupByCustomer<T extends { customer_id: string }>(bookings: T[]) {
  const byCustomer = new Map<string, T[]>();
  for (const b of bookings) {
    const list = byCustomer.get(b.customer_id);
    if (list) list.push(b);
    else byCustomer.set(b.customer_id, [b]);
  }
  return byCustomer;
}

// One customer, from their rows. today is "2026-10-17" in Swedish time.
// bookings may be everyone's or only this customer's (from groupByCustomer), both work.
// firstVisit: the customer's first visit before the fetched bookings ("2023-05-02"), for "Kund sedan".
export function describe(c: CustomerRow, bookings: BookingRow[], today: string, now = Date.now(), firstVisit?: string): Customer {
  const sub = (Array.isArray(c.subscriptions) ? c.subscriptions[0] : c.subscriptions) ?? null;
  const mine = bookings.filter((b) => b.customer_id === c.id).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const live = mine.filter((b) => b.status !== "cancelled");
  const next = live.find((b) => keyOf(b.starts_at) >= today && b.status === "confirmed");
  // Today counts as the last visit: a job set to Klar or Pågår today means the customer is not late.
  const last = [...live].reverse().find((b) => keyOf(b.starts_at) <= today);
  const year = today.slice(0, 4);

  // The state, in the order that matters most to the cleaner.
  let state: State;
  if (sub?.status === "cancelled") state = "Uppsagd";
  else if (sub?.status === "paused") state = "Pausad";
  else if (sub) {
    // Late: in season, no visit booked, and the last visit (or the start) is longer ago than the interval.
    // A Sommar abonnemang in October is resting, not late (no reminder e-mail).
    const from = last ? Date.parse(last.starts_at) : Date.parse(sub.started_on);
    state = inSeason(sub.season, today) && !next && now - from > sub.interval_weeks * 7 * DAY ? "Försenad" : "Aktiv";
  } else state = live.length > 0 && (next || (last && now - Date.parse(last.starts_at) < 365 * DAY)) ? "Engång" : "Inaktiv";

  // The done visits up to today (oldest first), for visits, lastVisit and avgPrice.
  const done = live.filter((b) => b.status === "done" && keyOf(b.starts_at) <= today);
  const latest = done[done.length - 1];

  const statusText: Record<string, string> = { done: "klar", cancelled: "avbokad", in_progress: "pågår", confirmed: "bokad" };
  return {
    id: c.id,
    no: c.customer_no,
    name: c.name,
    firstName: c.first_name ?? splitName(c.name).first,
    lastName: c.last_name ?? splitName(c.name).last,
    initials: initialsOf(c.name),
    phone: c.phone ?? "",
    email: c.email ?? "",
    address: c.address ?? "",
    postal: postal(c.postal_code),
    city: c.city ?? "",
    portkod: c.portkod ?? "",
    notis: c.notis ?? "",
    note: c.staff_note ?? "",
    // Saved as 12 digits, shown the way people write it: "191212121212" -> "19121212-1212"
    personnummer: (c.personnummer ?? "").replace(/^(\d{8})(\d{4})$/, "$1-$2"),
    sub,
    state,
    next: next ? keyOf(next.starts_at) : null,
    // The earliest we know of: the first visit (also before the 400 days), or the day the abonnemang started.
    since: [firstVisit ?? null, mine[0] ? keyOf(mine[0].starts_at) : null, sub?.started_on ?? null].filter((x): x is string => !!x).sort()[0] ?? null,
    rutUsed: live
      .filter((b) => b.status === "done" && keyOf(b.starts_at).startsWith(year))
      // With windows the RUT amount was saved. Without, the price paid after RUT equals the RUT (half each).
      .reduce((sum, b) => sum + (b.windows ? (b.windows.rutSek ?? 0) : b.price_sek), 0),
    history: [...mine]
      .reverse()
      .filter((b) => keyOf(b.starts_at) <= today)
      .slice(0, 6)
      .map((b) => ({ id: b.id, day: keyOf(b.starts_at), text: `${b.services?.name ?? "Besök"} ${statusText[b.status] ?? b.status}` })),
    // Latest first like the history, so the list reads as one timeline: the far visits on top, the next one just
    // above today. At most 6 (an abonnemang keeps 4 booked).
    coming: live
      .filter((b) => b.status === "confirmed" && keyOf(b.starts_at) > today)
      .slice(0, 6)
      .reverse()
      .map((b) => ({ id: b.id, day: keyOf(b.starts_at), text: `${b.services?.name ?? "Besök"} bokad` })),
    visits: done.length,
    lastVisit: latest ? { day: keyOf(latest.starts_at), price: latest.price_sek, windows: latest.windows ?? null } : null,
    avgPrice: done.length ? Math.round(done.reduce((sum, b) => sum + b.price_sek, 0) / done.length) : null,
  };
}

// Abonnemang money per month, over the year: price per visit times visits per month
// (52 weeks, or 30 for Säsong, / 12 months / interval).
const monthly = (s: Subscription) => (s.price_sek * seasonWeeks(s.season)) / 12 / s.interval_weeks;

export function subscriptionSummary(customers: Customer[], today: string) {
  const subs = customers.map((c) => c.sub).filter((s): s is Subscription => !!s);
  const month = today.slice(0, 7);
  const active = subs.filter((s) => s.status === "active");
  // The last 12 months: what the active abonnemang were worth at the end of each month.
  const [y, m] = month.split("-").map(Number);
  const trend = Array.from({ length: 12 }, (_, i) => {
    const end = new Date(Date.UTC(y, m - 12 + i + 1, 0)).toISOString().slice(0, 10);
    return Math.round(
      subs
        // A paused one counts until the day it was paused, also when it was ended later (Säg upp keeps that day).
        // Paused without a day: never.
        .filter(
          (s) =>
            s.started_on <= end &&
            (!s.cancelled_on || s.cancelled_on > end) &&
            !(s.paused_on ? s.paused_on <= end : s.status === "paused"),
        )
        .reduce((sum, s) => sum + monthly(s), 0),
    );
  });
  return {
    perMonth: Math.round(active.reduce((sum, s) => sum + monthly(s), 0)),
    active: active.length,
    paused: subs.filter((s) => s.status === "paused").length,
    cancelledThisMonth: subs.filter((s) => s.status === "cancelled" && s.cancelled_on?.startsWith(month)).length,
    trend,
  };
}

// The filter chips on the Kunder page, and the counts in the sidebar.
export const FILTERS = ["alla", "abonnemang", "engang", "forsenade", "pausade"] as const;
export type Filter = (typeof FILTERS)[number];
export const FILTER_LABEL: Record<Filter, string> = {
  alla: "Alla",
  abonnemang: "Abonnemang",
  engang: "Engång",
  forsenade: "Försenade",
  pausade: "Pausade",
};
// The customers of one abonnemang plan (Guld, Silver, Brons), running or paused, not ended.
// The sidebar's "Planer" and the Kunder list (?plan=Guld) use it.
export const inPlan = (c: Customer, plan: string) => !!c.sub && c.sub.status !== "cancelled" && c.sub.plan === plan;

export function inFilter(c: Customer, f: Filter) {
  if (f === "abonnemang") return !!c.sub && c.sub.status !== "cancelled";
  if (f === "engang") return !c.sub || c.sub.status === "cancelled";
  if (f === "forsenade") return c.state === "Försenad";
  if (f === "pausade") return c.state === "Pausad";
  return true;
}
