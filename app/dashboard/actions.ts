"use server";
// @map Server Actions for the dashboard: create bookings and change their status.
// Every change goes through write() (lib/db/index.ts): one batch, all or nothing, written in the Ändringslogg.

import { revalidatePath } from "next/cache";
import { and, asc, count, desc, eq, gt, inArray, isNotNull, isNull, like, lt, lte, ne, or } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { RULES, cleanPersonnummer, cleanPhone, firstProblem, fullName } from "@/lib/customerRules";
import { getSession } from "@/lib/auth";
import { actorOf, autoFromHere, dbMessage, getDb, isUnique, nextNo, write, type Actor } from "@/lib/db";
import { bookingRequests, bookings, customers, services, streets, subscriptions, trash } from "@/lib/db/schema";
import { getSettings } from "@/lib/settings";
import { confirmText, sendSms, toE164 } from "@/lib/sms";
import { findJobs } from "@/lib/db/bookings";
import { lookupPostcode, type Place } from "@/lib/postnummer";
import { isStatus } from "@/lib/status";
import { fold } from "@/lib/fold";
import { DONE_LOCK_DAYS, isLocked, todayKey, type Booking } from "@/lib/jobs";
import type { KnownStreet } from "@/lib/places";
import { findPlan, includesOf, termsProblem, visitDays } from "@/lib/customers";
import { loadPlans } from "@/lib/plans";
import { partsOf, pickFreeStart, toIso, usualStart } from "@/lib/when";
import { pickedOf, quote, readPicked, samePicked, typedRabatt, type Picked } from "@/lib/pricing";
import { loadPriceItems } from "@/lib/priceList";

export type FormState = { ok: boolean; message: string };

const GAP_MIN = 30; // two jobs must be at least 30 minutes apart
const clock = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", hour: "2-digit", minute: "2-digit" });
const dayText = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", weekday: "short", day: "numeric", month: "short" });

// The logged in staff member (who the Ändringslogg names), or null (lib/auth.ts).
async function staff(): Promise<Actor | null> {
  const session = await getSession();
  return session ? actorOf(session.user) : null;
}
const NOT_LOGGED_IN: FormState = { ok: false, message: "Du är inte inloggad." };
// A failed read or save as a message: "Kunde inte läsa besöken: <the database's words>".
const fail = (what: string) => (e: unknown) => `${what}: ${dbMessage(e)}`;

// The first job (not cancelled) that starts less than 30 minutes before or after this time.
// exceptId: when moving a job, it must not clash with itself.
async function firstClash(startMs: number, exceptId?: string) {
  const gap = GAP_MIN * 60 * 1000;
  try {
    const hit = await getDb().query.bookings.findFirst({
      columns: { starts_at: true },
      with: { customers: { columns: { name: true } } },
      where: and(
        ne(bookings.status, "cancelled"),
        gt(bookings.starts_at, new Date(startMs - gap).toISOString()),
        lt(bookings.starts_at, new Date(startMs + gap).toISOString()),
        exceptId ? ne(bookings.id, exceptId) : undefined,
      ),
      orderBy: asc(bookings.starts_at),
    });
    return { hit: hit ?? null };
  } catch (e) {
    return { error: dbMessage(e) };
  }
}

// A new or moved job's time, the same rules for both: a real time, not passed (an hour's grace, for a job
// written in afterwards), at most a year ahead. null: fine.
function startProblem(startMs: number) {
  const HOUR = 60 * 60 * 1000;
  if (Number.isNaN(startMs)) return "Välj datum och tid.";
  if (startMs < Date.now() - HOUR) return "Tiden har redan passerat.";
  if (startMs > Date.now() + 366 * 24 * HOUR) return "Välj en tid inom ett år.";
  return null;
}

// The same, as a message for the form (null: the time is free).
async function findClash(startMs: number, exceptId?: string) {
  const found = await firstClash(startMs, exceptId);
  // A failed check must block: returning null here would mean "free" and allow a double booking.
  if ("error" in found) return `Kunde inte kolla krockar: ${found.error}`;
  const hit = found.hit;
  if (!hit) return null;
  return `Krockar med ${hit.customers?.name ?? "en annan bokning"} kl. ${clock.format(new Date(hit.starts_at))}. Välj en tid minst ${GAP_MIN} minuter ifrån.`;
}

// ---- Abonnemang visits: plan the coming ones, at a free time ----

// How many coming visits an active abonnemang always has booked (the next ones are booked at once,
// and when one is done the next one is added).
const VISITS_AHEAD = 4;
// Changes the app makes by itself, not by a tap (the next abonnemang visits booked or taken away, the coming
// visits that follow a changed abonnemang) are written with auto: true, so the Ändringslogg marks them
// "Automatiskt" and a status tap does not look like the person also made a new job.
type Visit = { startsAt: string; clash?: string }; // clash: the time of the job it was moved away from

// The free time nearest to the wanted one on the same day: the time itself, then 30 minutes later, 30 earlier,
// 60 later ... at most 4 hours away, and only between 07:00 and 18:00. A string: why there was none.
async function freeStart(wantedMs: number): Promise<Visit | string> {
  const gap = GAP_MIN * 60 * 1000;
  // Every start that could be in the way (the search goes at most 4 hours each side), read once.
  const rows = await getDb()
    .select({ starts_at: bookings.starts_at })
    .from(bookings)
    .where(
      and(
        ne(bookings.status, "cancelled"),
        gt(bookings.starts_at, new Date(wantedMs - 9 * gap).toISOString()),
        lt(bookings.starts_at, new Date(wantedMs + 9 * gap).toISOString()),
      ),
    )
    .catch(fail("Kunde inte kolla krockar"));
  if (typeof rows === "string") return rows;
  const taken = rows.map((b) => Date.parse(b.starts_at));
  const at = pickFreeStart(wantedMs, taken, gap); // tested in tests/when.test.mjs
  if (at === wantedMs) return { startsAt: new Date(wantedMs).toISOString() };
  if (at !== null) {
    // The job it was moved away from, so the form can say why.
    const hit = Math.min(...taken.filter((t) => Math.abs(t - wantedMs) < gap));
    return { startsAt: new Date(at).toISOString(), clash: clock.format(new Date(hit)) };
  }
  return `Ingen ledig tid ${dayText.format(new Date(wantedMs))} nära kl. ${clock.format(new Date(wantedMs))}. Välj en annan första tid.`;
}

// The next visits after the one at fromIso: every interval, the same time of day, each at a free time.
// Which days: visitDays (lib/customers.ts, tested): one Kristi himmelsfärd does not turn a Thursday customer
// into a Friday customer for good, no day that has passed, none out of a Säsong.
async function planVisits(fromIso: string, weeks: number, season: string, count: number): Promise<Visit[] | string> {
  const { day: firstDay, hour, minute } = partsOf(fromIso);
  const days = visitDays(firstDay, weeks, season, count, todayKey());
  // Each visit is on its own day, so the free times can be looked up side by side.
  const visits = await Promise.all(days.map((d) => freeStart(Date.parse(toIso(d, hour, minute)))));
  return visits.find((v): v is string => typeof v === "string") ?? (visits as Visit[]);
}

// Shown under Prognos in Ny bokning while you choose: where the next visits would land.
export async function previewVisits(startsAt: string, weeks: number, season: string): Promise<{ visits: Visit[] } | { error: string }> {
  if (!(await staff())) return { error: "Du är inte inloggad." };
  if (Number.isNaN(Date.parse(startsAt)) || termsProblem(weeks, season)) return { error: "Ogiltigt val." };
  // The first visit counts as one of the VISITS_AHEAD, the same as createBooking books and topUpVisits keeps.
  const visits = await planVisits(startsAt, weeks, season, VISITS_AHEAD - 1);
  return typeof visits === "string" ? { error: visits } : { visits };
}

// A new abonnemang visit or job row: the database gives it its jobbnummer in the insert itself.
const newJob = (row: Omit<typeof bookings.$inferInsert, "job_no">) => getDb().insert(bookings).values({ ...row, job_no: nextNo("job_no") });

// Keeps exactly VISITS_AHEAD coming visits booked for an active abonnemang, counted on from its latest visit.
// Called after a visit changes (Klar, Avbokad, back again, deleted), when it starts again, and after its terms
// change. One too many (an Avbokad visit brought back after its replacement was booked): the last one goes.
// An abonnemang without any visit gets none and says so: staff book the first one in Ny bokning.
// shortcut: two saves in the same second could both add visits; fine for 1 or 2 staff, a database lock if more.
async function topUpVisits(actor: Actor, subscriptionId: string | null | undefined) {
  if (!subscriptionId) return null;
  const sub = await getDb()
    .query.subscriptions.findFirst({
      columns: { id: true, customer_id: true, status: true, interval_weeks: true, season: true, price_sek: true, windows: true },
      where: eq(subscriptions.id, subscriptionId),
    })
    .catch(fail("Kunde inte läsa abonnemanget"));
  if (typeof sub === "string") return sub;
  if (!sub) return null;
  const top = await topUpQueries(sub);
  if (typeof top === "string") return top;
  if (!top.queries.length) return top.note ?? null;
  return write({ ...actor, auto: true }, ...top.queries).then(() => null, fail("Kunde inte boka nästa besök"));
}

type SubTerms = Pick<typeof subscriptions.$inferSelect, "id" | "customer_id" | "status" | "interval_weeks" | "season" | "price_sek" | "windows">;

// What topUpVisits writes, without writing it, so writeSubscription can put it in its own batch with the new terms.
// dropAfter: the coming visits after this moment are taken away in that same batch (dropQueries), so they do not
// count. A string: why no visits could be planned (nothing should be saved then). note: saved, but say this.
async function topUpQueries(sub: SubTerms, dropAfter?: string): Promise<{ queries: BatchItem<"sqlite">[]; note?: string } | string> {
  if (sub.status !== "active") return { queries: [] };
  const db = getDb();
  const kept = dropAfter ? or(ne(bookings.status, "confirmed"), lte(bookings.starts_at, dropAfter)) : undefined;
  const read = await Promise.all([
    // The latest visits (the next ones are counted from the newest, on the usual weekday and time of these four)
    // and the coming ones that are only booked.
    db
      .select({ starts_at: bookings.starts_at, service_id: bookings.service_id })
      .from(bookings)
      .where(and(eq(bookings.subscription_id, sub.id), ne(bookings.status, "cancelled"), kept))
      .orderBy(desc(bookings.starts_at))
      .limit(4),
    db
      .select({ id: bookings.id, notes: bookings.notes })
      .from(bookings)
      .where(and(eq(bookings.subscription_id, sub.id), eq(bookings.status, "confirmed"), gt(bookings.starts_at, new Date().toISOString()), kept))
      .orderBy(asc(bookings.starts_at)),
  ]).catch(fail("Kunde inte läsa besöken"));
  if (typeof read === "string") return read;
  const [visits, coming] = read;
  if (!visits.length) return { queries: [], note: "Inga besök är bokade. Boka det första besöket i Ny bokning." };
  // Too many: the last ones go (not one with a note, that is real information).
  const extra = coming.slice(VISITS_AHEAD).filter((v) => !v.notes).map((v) => v.id);
  if (extra.length) return { queries: [db.delete(bookings).where(inArray(bookings.id, extra))] };
  const missing = VISITS_AHEAD - coming.length;
  if (missing <= 0) return { queries: [] };
  const from = usualStart(visits.map((v) => v.starts_at)); // tested in tests/when.test.mjs
  const planned = await planVisits(toIso(from.day, from.hour, from.minute), sub.interval_weeks, sub.season, missing);
  if (typeof planned === "string") return planned;
  return {
    queries: planned.map((v) =>
      newJob({
        customer_id: sub.customer_id,
        service_id: visits[0].service_id,
        starts_at: v.startsAt,
        price_sek: sub.price_sek,
        status: "confirmed",
        windows: sub.windows,
        subscription_id: sub.id,
      }),
    ),
  };
}

// Takes away the coming visits of an abonnemang that are still only booked (not started, not done),
// after the given moment. Used when it is paused or ended, and before its visits are planned again.
// A visit with a note (Anteckning) is not deleted but becomes Avbokad, so the note is not lost.
function dropQueries(subscriptionId: string, afterIso: string) {
  const db = getDb();
  const coming = and(eq(bookings.subscription_id, subscriptionId), eq(bookings.status, "confirmed"), gt(bookings.starts_at, afterIso));
  return [db.delete(bookings).where(and(coming, isNull(bookings.notes))), db.update(bookings).set({ status: "cancelled" }).where(and(coming, isNotNull(bookings.notes)))];
}
async function dropComingVisits(actor: Actor, subscriptionId: string, afterIso: string) {
  return write({ ...actor, auto: true }, ...dropQueries(subscriptionId, afterIso)).then(() => null, fail("Kunde inte ta bort kommande besök"));
}

// Asked by the form while you pick a time, so the warning shows before you press save.
export async function checkSlot(startsAt: string, exceptId?: string): Promise<{ clash: string | null }> {
  const startMs = Date.parse(startsAt);
  if (!(await staff()) || Number.isNaN(startMs)) return { clash: null };
  return { clash: await findClash(startMs, exceptId) };
}

// Prices the windows a form sent, with the price list from the database (never prices from the browser).
// null: no windows and no travel fee picked. A string: what went wrong.
async function priceWindows(form: FormData) {
  const picked = readPicked(form);
  if (typeof picked === "string") return picked;
  if (!Object.keys(picked.qty).length && !picked.travel) return null;
  // The same rows as the form showed (lib/priceList.ts), read again here: never prices from the browser.
  const items = await loadPriceItems();
  if (!items) return "Kunde inte läsa prislistan. Försök igen.";
  const q = quote(items, picked);
  // A rabatt bigger than the labour with RUT would show on the job but not be taken off: refused.
  if (typedRabatt(q.lines) > q.rabatt) return `Rabatten kan vara högst ${q.rabatt} kr (arbetet med RUT).`;
  return q;
}

// What a booking costs and the windows saved with it, for a new job (createBooking) and a changed one
// (updateBookingWindows), so both follow the same rules:
// - the Prislista price of the windows (every job has counted windows);
// - never more than 100 000 kr: a typo in a count must not be saved (the same limit as writeSubscription);
// - an abonnemang visit with exactly the abonnemang's windows keeps the agreed price per visit,
//   even if the Prislista changed since the abonnemang was saved.
// customerId "new": a customer made in this same save, so there is no abonnemang yet.
async function priceBooking(form: FormData, serviceId: number, customerId: string) {
  const db = getDb();
  const service = await db.select({ id: services.id }).from(services).where(eq(services.id, serviceId)).get().catch(() => undefined);
  if (!service) return "Tjänsten finns inte.";
  const priced = await priceWindows(form);
  if (typeof priced === "string") return priced;
  // Windows are needed: the company prices every job from the Prislista (no job without counted windows).
  if (!priced?.hasWindows) return "Välj minst ett fönster, priset räknas från prislistan.";
  if (priced.toPay > 100_000) return "Priset blir över 100 000 kr. Kolla antalet fönster.";
  const result = { price: priced.toPay, windows: priced.windows };
  if (customerId !== "new") {
    const sub = await db.query.subscriptions
      .findFirst({ columns: { windows: true, price_sek: true, status: true }, where: eq(subscriptions.customer_id, customerId) })
      .catch(() => undefined);
    if (sub?.windows && sub.status !== "cancelled" && samePicked(pickedOf(sub.windows), pickedOf(priced.windows))) {
      // agreed: the job card says "Abonnemang", so staff see why the price is the agreed one.
      return { price: sub.price_sek, windows: { ...sub.windows, agreed: true } };
    }
  }
  return result;
}

// Change what a booked job contains: the service and the windows. The price is worked out again
// from the database (priceBooking), never taken from the form. The customer and the time stay.
export async function updateBookingWindows(id: string, form: FormData): Promise<FormState> {
  const actor = await staff();
  if (!actor) return NOT_LOGGED_IN;
  const serviceId = Number(form.get("service_id"));
  if (!id) return { ok: false, message: "Inget jobb valt." };
  if (!Number.isInteger(serviceId) || serviceId <= 0) return { ok: false, message: "Välj en tjänst." };

  const db = getDb();
  const booking = await db.select({ customer_id: bookings.customer_id }).from(bookings).where(eq(bookings.id, id)).get().catch(fail("Kunde inte läsa jobbet"));
  if (typeof booking === "string") return { ok: false, message: booking };
  if (!booking) return { ok: false, message: "Jobbet finns inte längre." };

  const priced = await priceBooking(form, serviceId, booking.customer_id);
  if (typeof priced === "string") return { ok: false, message: priced };
  const saved = await write(
    actor,
    // windows null takes away windows that were there before (back to the service price).
    db.update(bookings).set({ service_id: serviceId, price_sek: priced.price, windows: priced.windows }).where(eq(bookings.id, id)).returning({ id: bookings.id }),
  ).catch(fail("Kunde inte spara"));
  if (typeof saved === "string") return { ok: false, message: saved };
  if (!(saved[0] as unknown[]).length) return { ok: false, message: "Jobbet finns inte längre." };
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Jobbet är ändrat" };
}

// One job with everything its card needs, for a line in a customer's Historik on Kunder (opens that job).
// null: gone, or not logged in.
export async function loadJob(id: string): Promise<Booking | null> {
  if (!(await staff()) || !id) return null;
  return findJobs(eq(bookings.id, id), { limit: 1 }).then(
    (r) => r[0] ?? null,
    () => null,
  );
}

// The windows saved on a customer's abonnemang and its agreed price per visit, to fill Ny bokning (an Engång
// job with exactly these windows is saved at that price, see priceBooking). null: none (or no abonnemang).
export async function subscriptionWindows(customerId: string): Promise<{ picked: Picked; price: number } | null> {
  if (!(await staff()) || !customerId) return null;
  const sub = await getDb()
    .query.subscriptions.findFirst({ columns: { windows: true, status: true, price_sek: true }, where: eq(subscriptions.customer_id, customerId) })
    .catch(() => undefined);
  if (!sub?.windows || sub.status === "cancelled") return null;
  return { picked: pickedOf(sub.windows), price: sub.price_sek };
}

export async function createBooking(_prev: FormState, formData: FormData): Promise<FormState> {
  // 1. Only logged in staff may create bookings.
  const actor = await staff();
  if (!actor) return NOT_LOGGED_IN;
  const db = getDb();

  // 2. Read the form fields.
  const pickedCustomer = String(formData.get("customer_id") ?? "");
  const serviceId = Number(formData.get("service_id"));
  const startsAt = String(formData.get("starts_at") ?? "");
  const notes = String(formData.get("notes") ?? "").trim();
  // Abonnemang: start one and book its first visit plus the next ones. Otherwise a one-time job (Engång).
  const isAbo = formData.get("kind") === "abonnemang";
  const plan = String(formData.get("plan") ?? "");
  const weeks = Number(formData.get("interval_weeks"));
  const season = String(formData.get("season") ?? "");

  // 3. Validate. Never trust what the browser sends.
  if (!pickedCustomer) return { ok: false, message: "Välj en kund." };
  if (!Number.isInteger(serviceId)) return { ok: false, message: "Välj en tjänst." };
  const startMs = Date.parse(startsAt);
  const badStart = startProblem(startMs);
  if (badStart) return { ok: false, message: badStart };
  if (notes.length > 500) return { ok: false, message: "Anteckningen får vara max 500 tecken." };
  // The plans as saved in Inställningar (or the usual three when they cannot be read).
  const chosenPlan = isAbo ? findPlan((await loadPlans()).plans, plan) : undefined;
  if (isAbo) {
    if (!chosenPlan) return { ok: false, message: "Välj en plan." };
    const badTerms = termsProblem(weeks, season);
    if (badTerms) return { ok: false, message: badTerms };
  }

  // 3b. A request from the site (Förfrågningar > Bekräfta): only while it is open, so one request never gives two
  //     jobs. shortcut: two people pressing save on it in the same second can both pass; fine for 1 or 2 staff.
  const requestId = String(formData.get("request_id") ?? "");
  const request = requestId
    ? await db
        .select({ status: bookingRequests.status, first_name: bookingRequests.first_name, phone: bookingRequests.phone })
        .from(bookingRequests)
        .where(eq(bookingRequests.id, requestId))
        .get()
        .catch(fail("Kunde inte läsa förfrågan"))
    : undefined;
  if (typeof request === "string") return { ok: false, message: request };
  if (requestId && request?.status !== "open") return { ok: false, message: "Förfrågan är redan hanterad." };

  // 4. Never two jobs within 30 minutes. Checked here too, because the form's warning may be old.
  // shortcut: two people pressing save in the same second can both pass this check; fine for 1 or 2 staff,
  // upgrade with a database trigger that checks if more people book at once.
  const clash = await findClash(startMs);
  if (clash) return { ok: false, message: clash };

  // 5. Take the price from the database, not from the form.
  // A new abonnemang is priced from today's Prislista, never an older agreed price ("new" skips that look-up).
  const priced = await priceBooking(formData, serviceId, isAbo ? "new" : pickedCustomer);
  if (typeof priced === "string") return { ok: false, message: priced };
  const { price, windows } = priced;

  // 5b. Abonnemang: one per customer. A running or paused one with visits is changed from a visit (the pencil)
  //     or on Kunder. One with no coming visit (started on Kunder, or after a pause) gets its first one here.
  //     Then plan the next visits now, before anything is saved, so a problem saves nothing.
  let oldSub: { id: string; status: string; started_on: string } | undefined;
  let coming: Visit[] = [];
  if (isAbo) {
    if (pickedCustomer !== "new") {
      const sub = await db.query.subscriptions
        .findFirst({ columns: { id: true, status: true, started_on: true }, where: eq(subscriptions.customer_id, pickedCustomer) })
        .catch(fail("Kunde inte läsa abonnemanget"));
      if (typeof sub === "string") return { ok: false, message: sub };
      if (sub && sub.status !== "cancelled") {
        const booked = await db
          .select({ n: count() })
          .from(bookings)
          .where(and(eq(bookings.subscription_id, sub.id), eq(bookings.status, "confirmed"), gt(bookings.starts_at, new Date().toISOString())))
          .then(([r]) => r.n, fail("Kunde inte läsa besöken"));
        if (typeof booked === "string") return { ok: false, message: booked };
        if (booked) return { ok: false, message: "Kunden har redan ett abonnemang. Ändra det med pennan på ett besök, eller boka Engång." };
      }
      oldSub = sub;
    }
    // The first visit plus the next ones: VISITS_AHEAD coming visits in all, the number topUpVisits keeps.
    const planned = await planVisits(new Date(startMs).toISOString(), weeks, season, VISITS_AHEAD - 1);
    if (typeof planned === "string") return { ok: false, message: planned };
    coming = planned;
  }

  // 6. New customer? Checked with the same rules as the form shows in the browser (lib/customerRules.ts).
  //    The ids are made here, so the customer, the abonnemang and the jobs can be saved in one batch.
  const isNew = pickedCustomer === "new";
  const customerId = isNew ? crypto.randomUUID() : pickedCustomer;
  const queries = [];
  if (isNew) {
    const read = (key: string) => String(formData.get(key) ?? "");
    const values = {
      first_name: read("first_name"),
      last_name: read("last_name"),
      personnummer: read("personnummer"),
      phone: read("phone"),
      email: read("email"),
      address: read("address"),
      postal_code: read("postal_code"),
      city: read("city"),
    };
    const problem = firstProblem(values);
    if (problem) return { ok: false, message: problem };
    const firstName = values.first_name.trim();
    const lastName = values.last_name.trim();
    queries.push(
      db
        .insert(customers)
        .values({
          id: customerId,
          first_name: firstName,
          last_name: lastName,
          name: fullName(firstName, lastName), // the full name for lists, search and sorting
          email: values.email.trim(),
          phone: cleanPhone(values.phone), // saved the same way every time: 0701740605
          address: values.address.trim(),
          postal_code: values.postal_code.replace(/\s/g, ""),
          city: values.city.trim(),
          personnummer: cleanPersonnummer(values.personnummer), // always 12 digits: 198001011234
          customer_no: nextNo("customer_no"), // the kundnummer, given by the database
        })
        .returning({ customer_no: customers.customer_no }),
    );
  }

  // 7. Abonnemang: a new row, or the same row again after an earlier Säg upp, counted from today.
  const subId = isAbo ? (oldSub?.id ?? crypto.randomUUID()) : null;
  if (isAbo && chosenPlan) {
    const terms = {
      customer_id: customerId,
      plan,
      interval_weeks: weeks,
      price_sek: price,
      includes: [...chosenPlan.includes],
      season,
      status: "active",
      // A running one keeps its start (its months stay in the money trend); new or ended ones start today.
      started_on: oldSub && oldSub.status !== "cancelled" ? oldSub.started_on : todayKey(),
      cancelled_on: null,
      paused_on: null,
      windows,
    };
    queries.push(oldSub ? db.update(subscriptions).set(terms).where(eq(subscriptions.id, oldSub.id)) : db.insert(subscriptions).values({ id: subId!, ...terms }));
  }

  // 8. The booking: one job, or the abonnemang's first visit and the next ones.
  //    The note is for the job being booked now, not for every coming visit (a pause would otherwise keep
  //    those as Avbokad, since a visit with a note is never deleted).
  const starts = [new Date(startsAt).toISOString(), ...coming.map((v) => v.startsAt)];
  const firstJob = crypto.randomUUID(); // the job a request from the site points to
  for (const [i, iso] of starts.entries()) {
    queries.push(
      newJob({ id: i === 0 ? firstJob : undefined, customer_id: customerId, service_id: serviceId, price_sek: price, status: "confirmed", notes: i === 0 ? notes || null : null, windows, subscription_id: subId, starts_at: iso }),
    );
  }
  // The request it came from is done, in the same batch: no job without it, no confirmed request without a job.
  if (request) {
    queries.push(
      db
        .update(bookingRequests)
        .set({ status: "confirmed", booking_id: firstJob, handled_by: actor.email, handled_at: new Date().toISOString() })
        .where(and(eq(bookingRequests.id, requestId), eq(bookingRequests.status, "open"))),
    );
  }

  // All in one batch: if any part fails, nothing is saved (no half-made customer or abonnemang to clean up).
  let newNumber: number | null = null;
  try {
    const results = await write(actor, ...queries);
    if (isNew) newNumber = (results[0] as { customer_no: number | null }[])[0]?.customer_no ?? null;
  } catch (e) {
    // The database says this personnummer must be unique: someone with it exists already.
    if (isUnique(e) && dbMessage(e).includes("personnummer")) return { ok: false, message: "Det finns redan en kund med det personnumret. Välj befintlig kund." };
    return { ok: false, message: `Kunde inte spara: ${dbMessage(e)}` };
  }

  // 9. Tell Next.js to load the dashboard again with the new rows.
  revalidatePath("/dashboard", "layout");
  const saved = isAbo ? `Abonnemanget är sparat ✓ ${starts.length} besök bokade.` : "Bokningen är sparad ✓";
  // 10. A request from the site: the customer gets an SMS with the time. It never undoes the booking.
  let sms = "";
  if (request) {
    const to = toE164(request.phone);
    const sent = to ? await sendSms((await getSettings()).smsSender, to, confirmText(request.first_name, starts[0])) : false;
    sms = sent ? " SMS skickat." : " SMS skickades inte, ring kunden.";
  }
  return { ok: true, message: `${newNumber ? `${saved} Ny kund, kundnummer ${newNumber}.` : saved}${sms}` };
}

// The note on one job (Anteckning): change it, or empty it to take it away.
export async function saveBookingNote(id: string, notes: string): Promise<FormState> {
  const actor = await staff();
  if (!actor) return NOT_LOGGED_IN;
  const text = String(notes ?? "").trim();
  if (!id) return { ok: false, message: "Inget jobb valt." };
  // The same limit as when the job is booked (createBooking).
  if (text.length > 500) return { ok: false, message: "Anteckningen får vara max 500 tecken." };

  const saved = await write(
    actor,
    getDb().update(bookings).set({ notes: text || null }).where(eq(bookings.id, id)).returning({ id: bookings.id }),
  ).catch(fail("Kunde inte spara"));
  if (typeof saved === "string") return { ok: false, message: saved };
  if (!(saved[0] as unknown[]).length) return { ok: false, message: "Jobbet finns inte längre." };
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: text ? "Anteckningen är sparad" : "Anteckningen är borttagen" };
}

export async function updateBookingStatus(id: string, status: string): Promise<FormState> {
  // 1. Only logged in staff may change bookings.
  const actor = await staff();
  if (!actor) return NOT_LOGGED_IN;

  // 2. Only accept the four statuses the database allows.
  if (!id || !isStatus(status)) return { ok: false, message: "Ogiltig status." };
  const db = getDb();

  // 3. Bringing back an Avbokad job: another job may have been booked at that time meanwhile,
  //    and findClash skips cancelled jobs, so check the slot again first.
  if (status !== "cancelled") {
    const row = await db
      .select({ starts_at: bookings.starts_at, status: bookings.status })
      .from(bookings)
      .where(eq(bookings.id, id))
      .get()
      .catch(fail("Kunde inte läsa bokningen"));
    if (typeof row === "string") return { ok: false, message: row };
    if (row?.status === "cancelled") {
      const clash = await findClash(Date.parse(row.starts_at), id);
      if (clash) return { ok: false, message: clash };
    }
  }

  // 4. Update just this one booking. No row back means it was deleted by someone else meanwhile.
  const saved = await write(
    actor,
    db.update(bookings).set({ status }).where(eq(bookings.id, id)).returning({ subscription_id: bookings.subscription_id }),
  ).catch(fail("Kunde inte uppdatera"));
  if (typeof saved === "string") return { ok: false, message: saved };
  const changed = saved[0] as { subscription_id: string | null }[];
  if (!changed.length) return { ok: false, message: "Bokningen finns inte längre. Ladda om sidan." };

  // 5. A visit of an abonnemang: book the next one when one is done or cancelled (always four coming).
  const topUp = await topUpVisits(actor, changed[0].subscription_id);

  // 6. Reload the dashboard so the KPI cards follow the new status.
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: topUp ? `Status uppdaterad, men: ${topUp}` : "Status uppdaterad" };
}

export async function rescheduleBooking(id: string, startsAt: string): Promise<FormState> {
  // 1. Only logged in staff may move bookings.
  const actor = await staff();
  if (!actor) return NOT_LOGGED_IN;

  // 2. Same time rules as a new booking.
  const startMs = Date.parse(startsAt);
  const badStart = id ? startProblem(startMs) : "Välj datum och tid.";
  if (badStart) return { ok: false, message: badStart };

  // 3. Not within 30 minutes of another job (the job itself does not count).
  const clash = await findClash(startMs, id);
  if (clash) return { ok: false, message: clash };

  // 4. Move just this one booking.
  const saved = await write(
    actor,
    getDb().update(bookings).set({ starts_at: new Date(startMs).toISOString() }).where(eq(bookings.id, id)).returning({ id: bookings.id }),
  ).catch(fail("Kunde inte flytta"));
  if (typeof saved === "string") return { ok: false, message: saved };
  if (!(saved[0] as unknown[]).length) return { ok: false, message: "Bokningen finns inte längre. Ladda om sidan." };

  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Bokningen är flyttad ✓" };
}

// Removes a booking made by mistake (wrong customer, typed twice ...) into the Papperskorg, from where it can be
// restored (restoreBooking). A Klar job only within a month of its day (isLocked): after that it is closed income.
// A customer who cancels should be "Avbokad" instead, so the history and the numbers stay right.
// If the customer has no other bookings left, the customer goes too (most often made by the same mistake),
// so they do not stay behind in "Kunder per område"; a copy goes into the Papperskorg with the job. But a customer
// with an abonnemang, a portkod, a notis or an Anteckning is kept: that is real information.
export async function deleteBooking(id: string): Promise<FormState> {
  // 1. Only logged in staff may delete.
  const actor = await staff();
  if (!actor) return NOT_LOGGED_IN;
  if (!id) return { ok: false, message: "Ingen bokning vald." };
  const db = getDb();

  // 2. The whole row, so the Papperskorg can give it back as it was.
  const job = await db.select().from(bookings).where(eq(bookings.id, id)).get().catch(fail("Kunde inte läsa bokningen"));
  if (typeof job === "string") return { ok: false, message: job };
  if (!job) return { ok: false, message: "Bokningen finns inte längre. Ladda om sidan." };
  if (isLocked(job, todayKey())) return { ok: false, message: LOCKED };

  // 3. Was it the customer's last booking? Then the customer goes too (a copy with the job).
  // If a read fails we cannot be sure, so we keep the customer (keeping too much beats losing data).
  const left = await Promise.all([
    db.select({ n: count() }).from(bookings).where(and(eq(bookings.customer_id, job.customer_id), ne(bookings.id, id))).then(([r]) => r.n),
    db.select({ id: subscriptions.id }).from(subscriptions).where(eq(subscriptions.customer_id, job.customer_id)).get(),
    db.select().from(customers).where(eq(customers.id, job.customer_id)).get(),
  ]).catch(() => null);
  const cust = left?.[2];
  const takeCustomer = !!left && !!cust && left[0] === 0 && !left[1] && !cust.portkod?.trim() && !cust.notis?.trim() && !cust.staff_note?.trim();

  // 4. One batch: the copy into the Papperskorg, then the job (and the customer) out. All or nothing.
  const removed = await write(
    actor,
    db.insert(trash).values({ booking_id: id, booking: job, customer: takeCustomer ? cust : null, deleted_by: actor.email }),
    db.delete(bookings).where(eq(bookings.id, id)),
    ...(takeCustomer ? [db.delete(customers).where(eq(customers.id, job.customer_id))] : []),
  ).then(
    () => null,
    // The database's own guard (drizzle/0007_done_jobs_month.sql) said no: a Klar job past the month.
    (e: unknown) => (dbMessage(e).includes("klart jobb") ? LOCKED : fail("Kunde inte ta bort")(e)),
  );
  if (removed) return { ok: false, message: removed };

  // 5. A visit of an abonnemang: book a new one in its place, so four are still coming.
  const topUp = await topUpVisits(actor, job.subscription_id);

  // 6. Reload the dashboard: lists, counts, revenue and the customer tree.
  revalidatePath("/dashboard", "layout");
  // ", men:" keeps the job card open so the problem is seen (JobSheet's done()).
  const done = takeCustomer ? "Bokningen och kunden är borttagna" : "Bokningen är borttagen";
  return { ok: true, message: `${done}${topUp ? `, men: ${topUp}` : ""}. Ångra under Inställningar > Papperskorg.` };
}
const LOCKED = `Ett klart jobb kan bara tas bort inom ${DONE_LOCK_DAYS} dagar, sedan är det en stängd intäkt. Ändra status i stället.`;

// Gives a job from the Papperskorg back, as it was (its own jobbnummer too), with its customer when the
// customer went with it. Never on top of another job (the 30 minute rule), and never twice.
export async function restoreBooking(trashId: number): Promise<FormState> {
  const actor = await staff();
  if (!actor) return NOT_LOGGED_IN;
  const db = getDb();
  const item = await db.select().from(trash).where(eq(trash.id, trashId)).get().catch(fail("Kunde inte läsa papperskorgen"));
  if (typeof item === "string") return { ok: false, message: item };
  if (!item) return { ok: false, message: "Finns inte i papperskorgen längre. Ladda om sidan." };
  const job = item.booking;

  const there = await Promise.all([
    db.select({ id: bookings.id }).from(bookings).where(eq(bookings.id, job.id)).get(),
    db.select({ id: customers.id }).from(customers).where(eq(customers.id, job.customer_id)).get(),
    job.subscription_id ? db.select({ id: subscriptions.id }).from(subscriptions).where(eq(subscriptions.id, job.subscription_id)).get() : undefined,
  ]).catch(fail("Kunde inte läsa jobbet"));
  if (typeof there === "string") return { ok: false, message: there };
  const [exists, customerThere, subThere] = there;
  if (exists) return { ok: false, message: "Jobbet finns redan (återställt tidigare)." };
  if (!customerThere && !item.customer) return { ok: false, message: "Kunden finns inte längre, jobbet kan inte återställas." };
  if (job.status !== "cancelled") {
    const clash = await findClash(Date.parse(job.starts_at), job.id);
    if (clash) return { ok: false, message: `${clash} Flytta det andra jobbet först.` };
  }

  const restored = await write(
    actor,
    ...(customerThere ? [] : [db.insert(customers).values(item.customer!)]),
    // An abonnemang removed meanwhile: the visit comes back as a one-time job.
    db.insert(bookings).values({ ...job, subscription_id: subThere ? job.subscription_id : null }),
    db.delete(trash).where(eq(trash.id, trashId)),
  ).then(
    () => null,
    (e: unknown) => (isUnique(e) ? "Kunden har lagts till igen med samma personnummer. Kan inte återställa." : fail("Kunde inte återställa")(e)),
  );
  if (restored) return { ok: false, message: restored };

  // A visit back: one too many coming now, so the last booked one goes (topUpVisits keeps four).
  const topUp = await topUpVisits(actor, subThere ? job.subscription_id : null);
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: topUp ? `Jobbet är återställt, men: ${topUp}` : "Jobbet är återställt ✓" };
}

// Empties one row of the Papperskorg for good (the job and any customer copy with it), before the 90 days.
// Admin only: after this nothing can bring the job back.
export async function purgeTrash(trashId: number): Promise<FormState> {
  const session = await getSession();
  if (!session) return NOT_LOGGED_IN;
  if (session.user.role !== "admin") return { ok: false, message: "Bara en admin kan tömma papperskorgen." };
  if (!Number.isInteger(trashId)) return { ok: false, message: "Inget jobb valt." };
  const failed = await write(actorOf(session.user), getDb().delete(trash).where(eq(trash.id, trashId))).then(
    () => null,
    fail("Kunde inte ta bort"),
  );
  if (failed) return { ok: false, message: failed };
  revalidatePath("/dashboard/installningar/papperskorg");
  return { ok: true, message: "Borttaget för gott." };
}

// For the Ny kund form: which ort, kommun and län a postcode belongs to.
// Runs on the server so the browser does not have to download the whole postcode list.
export async function postcodeInfo(postalCode: string): Promise<Place | null> {
  if (!(await staff())) return null;
  return lookupPostcode(postalCode);
}

// For the Adress field in Ny kund: streets from the street list (scripts/load-streets.mjs) whose name,
// or a word in it, starts with what was typed. Both sides are folded, so "sodra" finds "Södra".
export async function findStreets(typed: string): Promise<KnownStreet[]> {
  if (!(await staff())) return [];
  // Characters that mean something in a LIKE pattern are dropped, they are never in a street name.
  const key = fold(typed).replace(/[%_",()\\*]/g, "");
  if (key.length < 2) return [];
  const find = (pattern: string, limit: number) =>
    getDb()
      .select({ name: streets.name, postal_code: streets.postal_code, city: streets.city })
      .from(streets)
      .where(like(streets.search, pattern))
      .orderBy(asc(streets.search), asc(streets.postal_code))
      .limit(limit)
      .catch(() => []);
  // Two asks: names that start with it first ("Storgatan"), then names with a later word that does ("Lilla Storgatan").
  const [start, word] = await Promise.all([find(`${key}%`, 15), find(`% ${key}%`, 10)]);
  return [...start, ...word].map((s) => ({ ...s, postal_code: s.postal_code ?? "" }));
}

// ---- Kunder page: abonnemang and access ----

// Pausa, Återuppta or Säg upp an abonnemang.
export async function setSubscriptionStatus(customerId: string, status: string): Promise<FormState> {
  const actor = await staff();
  if (!actor) return NOT_LOGGED_IN;
  if (!customerId || !["active", "paused", "cancelled"].includes(status)) return { ok: false, message: "Ogiltigt val." };

  // The days the money trend counts by (todayKey: the Swedish date, toISOString would give yesterday between
  // 00:00 and 02:00). paused_on: from that day on it no longer counts. Säg upp keeps the day it was paused, so an
  // abonnemang paused in June and ended in October does not count June to October.
  const days =
    status === "paused"
      ? { paused_on: todayKey(), cancelled_on: null }
      : status === "cancelled"
        ? { cancelled_on: todayKey() }
        : { paused_on: null, cancelled_on: null };
  const saved = await write(
    actor,
    getDb()
      .update(subscriptions)
      .set({ status, ...days })
      .where(
        and(
          eq(subscriptions.customer_id, customerId),
          // The same tap twice (or from an old page) changes nothing: Säg upp again must not move the end to today.
          ne(subscriptions.status, status),
          // Pausa and Återuppta never wake an ended abonnemang (a phone with an old page): starting again is done
          // with Ändra (saveSubscription), which also counts its months in the money trend from today.
          status !== "cancelled" ? ne(subscriptions.status, "cancelled") : undefined,
        ),
      )
      .returning({ id: subscriptions.id }),
  ).catch(fail("Kunde inte spara"));
  if (typeof saved === "string") return { ok: false, message: saved };
  const rows = saved[0] as { id: string }[];
  if (!rows.length) return { ok: false, message: "Inget att ändra: abonnemanget saknas eller är redan så. Ladda om sidan." };
  // Paused or ended: the coming visits that are only booked go. Started again: book the next ones.
  const visits = status === "active" ? await topUpVisits(actor, rows[0].id) : await dropComingVisits(actor, rows[0].id, new Date().toISOString());
  revalidatePath("/dashboard", "layout");
  if (visits) return { ok: false, message: `Abonnemanget är sparat, men: ${visits}` };
  return { ok: true, message: status === "paused" ? "Abonnemanget är pausat" : status === "active" ? "Abonnemanget är igång igen" : "Abonnemanget är uppsagt" };
}

// Start an abonnemang, or change plan, interval, price, what is included and season (the Kunder page).
// Its coming visits follow from now on.
export async function saveSubscription(customerId: string, form: FormData): Promise<FormState> {
  const actor = await staff();
  if (!actor) return NOT_LOGGED_IN;
  return writeSubscription(actor, customerId, form, new Date().toISOString());
}

// Ändra abonnemang from one of its visits (the pencil on the job card): from this visit on.
// This visit gets the new windows and price too, unless it is already done.
export async function saveSubscriptionFrom(bookingId: string, form: FormData): Promise<FormState> {
  const actor = await staff();
  if (!actor) return NOT_LOGGED_IN;
  const db = getDb();
  const visit = await db
    .select({ customer_id: bookings.customer_id, starts_at: bookings.starts_at, subscription_id: bookings.subscription_id })
    .from(bookings)
    .where(eq(bookings.id, bookingId))
    .get()
    .catch(fail("Kunde inte läsa besöket"));
  if (typeof visit === "string") return { ok: false, message: visit };
  if (!visit?.subscription_id) return { ok: false, message: "Besöket hör inte till ett abonnemang." };
  // An old visit of an ended abonnemang (opened from Historik) must not start it again and book new visits:
  // starting again is a choice made on Kunder.
  const sub = await db
    .select({ status: subscriptions.status })
    .from(subscriptions)
    .where(eq(subscriptions.id, visit.subscription_id))
    .get()
    .catch(fail("Kunde inte läsa abonnemanget"));
  if (typeof sub === "string") return { ok: false, message: sub };
  if (!sub || sub.status === "cancelled") return { ok: false, message: "Abonnemanget är uppsagt. Starta det igen på Kunder." };
  // The visits after this one follow; this one keeps its time and gets the new windows and price.
  return writeSubscription(actor, visit.customer_id, form, visit.starts_at, bookingId);
}

// Saves the abonnemang, then its visits after fromIso that are still only booked:
// a new interval or season plans them again (from the last visit before), otherwise they only get the new price.
// visitId: the visit it was changed from, which gets the new windows and price too (unless it is done).
async function writeSubscription(actor: Actor, customerId: string, form: FormData, fromIso: string, visitId?: string): Promise<FormState> {
  const plan = String(form.get("plan") ?? "");
  const weeks = Number(form.get("interval_weeks"));
  const season = String(form.get("season") ?? "Helår");
  // The windows of the abonnemang (optional), priced with the database's price list.
  const priced = await priceWindows(form);
  if (typeof priced === "string") return { ok: false, message: priced };
  // The price per visit comes only from the windows and the Prislista, never from a typed number.
  if (!priced?.hasWindows) return { ok: false, message: "Välj minst ett fönster, priset räknas från prislistan." };
  const price = priced.toPay;
  const { plans } = await loadPlans();
  const known = includesOf(plans);
  const includes = form.getAll("includes").map(String).filter((v) => known.includes(v));
  if (!customerId) return { ok: false, message: "Ingen kund vald." };
  if (!findPlan(plans, plan)) return { ok: false, message: "Välj en plan." };
  const badTerms = termsProblem(weeks, season);
  if (badTerms) return { ok: false, message: badTerms };
  if (price < 0 || price > 100_000) return { ok: false, message: "Priset blir över 100 000 kr per besök. Kolla antalet fönster." };

  // Read the old row first, so editing does not silently change its state.
  const db = getDb();
  const old = await db.query.subscriptions
    .findFirst({
      columns: { id: true, status: true, interval_weeks: true, season: true, windows: true, price_sek: true },
      where: eq(subscriptions.customer_id, customerId),
    })
    .catch(fail("Kunde inte läsa abonnemanget"));
  if (typeof old === "string") return { ok: false, message: old };
  // A paused abonnemang stays paused when you only change its plan or price.
  const status = old?.status === "paused" ? "paused" : "active";
  // New or started again after Säg upp: count from today, so the months they were gone are not counted as revenue.
  const restart = !old || old.status === "cancelled";

  // The coming visits that are only booked get the new price, saved together with the abonnemang (one batch).
  // Only those that still have the abonnemang's old windows: a visit given its own windows (extra work that day,
  // with its own price) keeps them. Without old windows to compare with (an old abonnemang): all of them.
  // A new abonnemang has none. An ended one started again can still have one (an Avbokad visit set back to
  // Bokad): it gets the new price too, like the visits topUpVisits books after it.
  let follow: string[] = [];
  if (old) {
    const comingRows = await db
      .select({ id: bookings.id, windows: bookings.windows })
      .from(bookings)
      .where(and(eq(bookings.subscription_id, old.id), eq(bookings.status, "confirmed"), gt(bookings.starts_at, fromIso)))
      .catch(fail("Kunde inte läsa besöken"));
    if (typeof comingRows === "string") return { ok: false, message: comingRows };
    const before = old.windows ? pickedOf(old.windows) : null;
    follow = comingRows.filter((v) => !before || !v.windows || samePicked(pickedOf(v.windows), before)).map((v) => v.id);
  }

  // A new row the first time, the same row after that (one abonnemang per customer).
  const subId = old?.id ?? crypto.randomUUID();
  const terms = {
    customer_id: customerId,
    plan,
    interval_weeks: weeks,
    price_sek: price,
    includes,
    season,
    status,
    cancelled_on: null,
    windows: priced.windows,
    // Started again: a pause before Säg upp is over too, or the money trend would leave it out for good.
    ...(restart ? { started_on: todayKey(), paused_on: null } : {}),
  };

  // The coming visits. New days only when the interval or season changed, so a visit moved by hand keeps its time.
  // Started again after Säg upp: always planned again (its old visits are gone), even with the same terms.
  // Planned BEFORE anything is saved, and saved in the same batch as the terms: if there is no free time, nothing
  // changes (before, the old visits were already gone and the abonnemang kept too few).
  const replan = restart || old.interval_weeks !== weeks || old.season !== season;
  let planned: { queries: BatchItem<"sqlite">[]; note?: string } = { queries: [] };
  if (replan) {
    // From a visit (the pencil) that visit is where the next ones are counted from. From Kunder (no visit) the
    // first coming visit stays where it was agreed and the ones after it follow the new terms; without it a
    // new abonnemang whose visits are all still coming would lose every one of them.
    let keepFrom = fromIso;
    if (!visitId) {
      const next = await db
        .select({ starts_at: bookings.starts_at })
        .from(bookings)
        .where(and(eq(bookings.subscription_id, subId), eq(bookings.status, "confirmed"), gt(bookings.starts_at, fromIso)))
        .orderBy(asc(bookings.starts_at))
        .get()
        .catch(fail("Kunde inte läsa besöken"));
      if (typeof next === "string") return { ok: false, message: next };
      keepFrom = next?.starts_at ?? fromIso;
    }
    // The missing visits at the new terms and price, as if the dropped ones were already gone.
    const top = await topUpQueries({ id: subId, customer_id: customerId, status, interval_weeks: weeks, season, price_sek: price, windows: priced.windows }, keepFrom);
    if (typeof top === "string") return { ok: false, message: `Inget sparades. ${top}` };
    planned = { queries: [...dropQueries(subId, keepFrom), ...top.queries], note: top.note };
  }

  const saved = await write(
    actor,
    old ? db.update(subscriptions).set(terms).where(eq(subscriptions.id, old.id)) : db.insert(subscriptions).values({ id: subId, ...terms }),
    // The visit it was changed from gets the new windows and price too (unless it is done).
    ...(visitId ? [db.update(bookings).set({ price_sek: price, windows: priced.windows }).where(and(eq(bookings.id, visitId), ne(bookings.status, "done")))] : []),
    // The coming visits follow by themselves: marked Automatiskt in the Ändringslogg.
    autoFromHere(),
    ...(follow.length ? [db.update(bookings).set({ price_sek: price, windows: priced.windows }).where(inArray(bookings.id, follow))] : []),
    ...planned.queries,
  ).then(() => null, fail("Kunde inte spara"));
  if (saved) return { ok: false, message: saved };
  revalidatePath("/dashboard", "layout");
  if (planned.note) return { ok: false, message: `Abonnemanget är sparat, men: ${planned.note}` };
  return { ok: true, message: "Abonnemanget är sparat" };
}

// One change to one customer row, with the usual answers: saved (null), gone, or the database's reason.
async function saveCustomer(actor: Actor, customerId: string, values: Partial<typeof customers.$inferInsert>): Promise<FormState | null> {
  try {
    const [rows] = await write(actor, getDb().update(customers).set(values).where(eq(customers.id, customerId)).returning({ id: customers.id }));
    if (!(rows as unknown[]).length) return { ok: false, message: "Kunden finns inte längre. Ladda om sidan." };
  } catch (e) {
    // Must be unique: another customer already has this personnummer.
    if (isUnique(e)) return { ok: false, message: "En annan kund har redan det personnumret." };
    return { ok: false, message: `Kunde inte spara: ${dbMessage(e)}` };
  }
  revalidatePath("/dashboard", "layout");
  return null;
}

// Change a customer's name, personnummer and contact details. The same rules as Ny kund (lib/customerRules.ts),
// and saved the same way (personnummer as 12 digits, phone as digits, postcode without space).
const CONTACT = ["personnummer", "first_name", "last_name", "phone", "email", "address", "postal_code", "city"] as const;
export async function saveContact(customerId: string, form: FormData): Promise<FormState> {
  const actor = await staff();
  if (!actor) return NOT_LOGGED_IN;
  if (!customerId) return { ok: false, message: "Ingen kund vald." };

  // Never trust the browser: check every field again.
  const read = (key: string) => String(form.get(key) ?? "");
  for (const key of CONTACT) {
    const problem = RULES[key](read(key));
    if (problem) return { ok: false, message: problem };
  }

  const failed = await saveCustomer(actor, customerId, {
    first_name: read("first_name").trim(),
    last_name: read("last_name").trim(),
    name: fullName(read("first_name"), read("last_name")), // the full name for lists, search and sorting
    personnummer: cleanPersonnummer(read("personnummer")),
    phone: cleanPhone(read("phone")),
    email: read("email").trim(),
    address: read("address").trim(),
    postal_code: read("postal_code").replace(/\s/g, ""),
    city: read("city").trim(),
  });
  return failed ?? { ok: true, message: "Sparat" };
}

// Ta bort kund (Kunder, admin only): for a customer made by mistake, with their abonnemang and booked or cancelled
// jobs, in one batch. Never one with a Klar or Pågår job: that work is in the books (end the abonnemang instead).
// Only Bokad and Avbokad jobs are deleted, so if a job became Klar meanwhile, the database's own guard
// (drizzle/0004_keep_customers.sql) refuses the customer and nothing at all is removed.
// No Papperskorg (it holds single jobs); the Ändringslogg keeps every row that went.
export async function deleteCustomer(customerId: string): Promise<FormState> {
  const session = await getSession();
  if (!session) return NOT_LOGGED_IN;
  if (session.user.role !== "admin") return { ok: false, message: "Bara en admin kan ta bort en kund." };
  if (!customerId) return { ok: false, message: "Ingen kund vald." };
  const db = getDb();
  const worked = await db
    .select({ n: count() })
    .from(bookings)
    .where(and(eq(bookings.customer_id, customerId), inArray(bookings.status, ["done", "in_progress"])))
    .then(([r]) => r.n)
    .catch(fail("Kunde inte läsa kundens jobb"));
  if (typeof worked === "string") return { ok: false, message: worked };
  if (worked > 0) {
    return { ok: false, message: `Kunden har ${worked} klara eller pågående jobb. De hör till bokföringen, så kunden kan inte tas bort. Avsluta abonnemanget i stället.` };
  }
  const failed = await write(
    actorOf(session.user),
    db.delete(bookings).where(and(eq(bookings.customer_id, customerId), inArray(bookings.status, ["confirmed", "cancelled"]))),
    db.delete(subscriptions).where(eq(subscriptions.customer_id, customerId)),
    db.delete(customers).where(eq(customers.id, customerId)),
  ).then(() => null, fail("Kunde inte ta bort kunden"));
  if (failed) return { ok: false, message: failed };
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Kunden är borttagen." };
}

// The staff's own note about a customer (Anteckning on Kunder). Never shown to the customer.
// Empty takes it away.
export async function saveStaffNote(customerId: string, note: string): Promise<FormState> {
  const actor = await staff();
  if (!actor) return NOT_LOGGED_IN;
  const text = String(note ?? "").trim();
  if (!customerId) return { ok: false, message: "Ingen kund vald." };
  if (text.length > 1000) return { ok: false, message: "Anteckningen får vara max 1000 tecken." };
  const failed = await saveCustomer(actor, customerId, { staff_note: text || null });
  return failed ?? { ok: true, message: text ? "Anteckningen är sparad" : "Anteckningen är borttagen" };
}

// Åtkomst: portkod and the rest of how to get in (Notis). The customer's own: later they also change it
// on Mina sidor. The staff change it here.
export async function saveAccess(customerId: string, portkod: string, notis: string): Promise<FormState> {
  const actor = await staff();
  if (!actor) return NOT_LOGGED_IN;
  if (portkod.length > 40 || notis.length > 500) return { ok: false, message: "För lång text." };
  const failed = await saveCustomer(actor, customerId, { portkod: portkod.trim() || null, notis: notis.trim() || null });
  return failed ?? { ok: true, message: "Sparat" };
}

// Förfrågningar > Avböj: a request from the site that will not be booked. It stays (declined) until the nightly
// backup workflow removes it after 30 days.
export async function declineRequest(id: string): Promise<FormState> {
  const actor = await staff();
  if (!actor) return NOT_LOGGED_IN;
  const done = await write(
    actor,
    getDb()
      .update(bookingRequests)
      .set({ status: "declined", handled_by: actor.email, handled_at: new Date().toISOString() })
      .where(and(eq(bookingRequests.id, id), eq(bookingRequests.status, "open")))
      .returning({ id: bookingRequests.id }),
  ).catch(fail("Kunde inte avböja"));
  if (typeof done === "string") return { ok: false, message: done };
  // No row: someone else confirmed or declined it a moment ago.
  if (!(done[0] as unknown[]).length) return { ok: false, message: "Förfrågan är redan hanterad." };
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Förfrågan är avböjd." };
}
