// @map Tests for the Kunder numbers (lib/customers.ts) and the Översikt revenue months (lib/insights.ts).
// Run: npm test. The "@/" imports inside those files work thanks to tests/alias.mjs.

import { test } from "node:test";
import assert from "node:assert/strict";
import { describe, groupByCustomer, parsePlan, subscriptionSummary, visitDays, visitsPerYear } from "../lib/customers.ts";
import { revenueByMonth } from "../lib/insights.ts";

const guld = {
  plan: "Guld",
  interval_weeks: 6,
  price_sek: 800,
  includes: [],
  season: "",
  status: "active",
  started_on: "2025-01-01",
  cancelled_on: null,
};
const customer = (id, sub) => ({
  id,
  customer_no: 1001,
  name: "Test Testsson",
  phone: null,
  email: "test@example.com",
  address: null,
  postal_code: null,
  city: null,
  portkod: null,
  notis: null,
  subscriptions: sub,
});
const booking = (id, customer_id, starts_at, status) => ({ id, customer_id, starts_at, price_sek: 800, status, services: null });

test("describe: a Guld customer cleaned today is not late", () => {
  const today = "2026-10-17";
  const now = Date.parse("2026-10-17T14:00:00Z");
  const all = [
    booking("b1", "c1", "2025-06-01T08:00:00Z", "done"), // long ago, more than 6 weeks
    booking("b2", "c1", "2026-10-17T08:00:00Z", "done"), // today, set to Klar
    booking("b3", "c2", "2026-10-20T08:00:00Z", "confirmed"), // someone else
  ];
  const mine = groupByCustomer(all).get("c1");
  assert.equal(mine.length, 2);
  assert.equal(describe(customer("c1", guld), mine, today, now).state, "Aktiv");
  // The same with everyone's bookings: describe still picks only its own.
  assert.equal(describe(customer("c1", guld), all, today, now).state, "Aktiv");
  // Without today's visit it really is late.
  assert.equal(describe(customer("c1", guld), [all[0]], today, now).state, "Försenad");
});

test("describe: a Säsong abonnemang is resting in November, not late; Helår is late", () => {
  const sommar = { ...guld, season: "Säsong" };
  const old = [booking("b1", "c1", "2026-09-30T08:00:00Z", "done")];
  assert.equal(describe(customer("c1", sommar), old, "2026-11-18", Date.parse("2026-11-18T12:00:00Z")).state, "Aktiv");
  assert.equal(describe(customer("c1", { ...guld, season: "Helår" }), old, "2026-11-18", Date.parse("2026-11-18T12:00:00Z")).state, "Försenad");
});

test("describe: RUT used this year counts done visits, with the saved RUT amount when there are windows", () => {
  const done = [
    booking("b1", "c1", "2026-03-01T08:00:00Z", "done"), // no windows: the 800 paid after RUT is the RUT too
    { ...booking("b2", "c1", "2026-04-01T08:00:00Z", "done"), windows: { rut: true, rutSek: 300, frameless: false, lines: [] } },
    booking("b3", "c1", "2025-12-01T08:00:00Z", "done"), // last year
    booking("b4", "c1", "2026-05-01T08:00:00Z", "cancelled"),
  ];
  assert.equal(describe(customer("c1", guld), done, "2026-10-18", Date.parse("2026-10-18T12:00:00Z")).rutUsed, 1100);
});

test("describe: done visits, the latest one and the average price (the Engång card)", () => {
  const rows = [
    { ...booking("b1", "c1", "2026-03-01T08:00:00Z", "done"), price_sek: 600 },
    { ...booking("b2", "c1", "2026-08-12T08:00:00Z", "done"), price_sek: 900 },
    booking("b3", "c1", "2026-09-01T08:00:00Z", "cancelled"), // not a visit
    booking("b4", "c1", "2026-11-01T08:00:00Z", "confirmed"), // still to come
  ];
  const c = describe(customer("c1", null), rows, "2026-10-18", Date.parse("2026-10-18T12:00:00Z"));
  assert.equal(c.visits, 2);
  assert.deepEqual(c.lastVisit, { day: "2026-08-12", price: 900, windows: null });
  assert.equal(c.avgPrice, 750);
  // No visits yet: nothing to show.
  const none = describe(customer("c2", null), [], "2026-10-18", Date.parse("2026-10-18T12:00:00Z"));
  assert.deepEqual([none.visits, none.lastVisit, none.avgPrice], [0, null, null]);
});

test("describe: Kund sedan uses the first visit from before the fetched 400 days", () => {
  const c = describe(customer("c1", guld), [booking("b1", "c1", "2026-03-01T08:00:00Z", "done")], "2026-10-18", Date.now(), "2023-05-02");
  assert.equal(c.since, "2023-05-02");
});

test("describe: Historik lists the booked visits to come above the past ones, latest first", () => {
  const rows = [
    booking("b1", "c1", "2026-09-14T08:00:00Z", "done"),
    booking("b2", "c1", "2026-11-12T08:00:00Z", "confirmed"),
    booking("b3", "c1", "2026-12-24T08:00:00Z", "confirmed"),
    booking("b4", "c1", "2026-11-20T08:00:00Z", "cancelled"), // an Avbokad visit is not coming
  ];
  const c = describe(customer("c1", guld), rows, "2026-10-18", Date.parse("2026-10-18T12:00:00Z"));
  assert.deepEqual(c.coming.map((h) => h.day), ["2026-12-24", "2026-11-12"]);
  assert.deepEqual(c.history.map((h) => h.day), ["2026-09-14"]);
});

test("subscriptionSummary: 800 kr every 6 weeks is 578 kr a month", () => {
  // 800 * 52 weeks / 12 months / 6 weeks = 577.78, rounded to 578
  const sum = subscriptionSummary([{ sub: guld }], "2026-10-17");
  assert.equal(sum.perMonth, 578);
  assert.equal(sum.active, 1);
});

test("subscriptionSummary trend: paused in June and ended in October stops counting in June", () => {
  const sub = { ...guld, status: "cancelled", paused_on: "2026-06-01", cancelled_on: "2026-10-01" };
  const { trend } = subscriptionSummary([{ sub }], "2026-10-17"); // November 2025 to October 2026
  assert.equal(trend[6], 578); // May: still running
  assert.equal(trend[7], 0); // June: paused, even though it was ended only in October
  assert.equal(trend[9], 0); // August
});

test("revenueByMonth: the 12 months up to January cross the new year", () => {
  const keys = revenueByMonth([], "2026-01-15").map((m) => m.key);
  assert.deepEqual(keys, [
    "2025-02", "2025-03", "2025-04", "2025-05", "2025-06", "2025-07",
    "2025-08", "2025-09", "2025-10", "2025-11", "2025-12", "2026-01",
  ]);
});

test("next visit day: the interval later, Säsong skips to April on the customer's weekday, red days move", () => {
  // The days planVisits books (visitDays itself, not a copy). today far back: no day counts as passed.
  const nextVisitDay = (day, weeks, season) => visitDays(day, weeks, season, 1, "2000-01-01")[0];
  assert.equal(nextVisitDay("2026-10-20", 8, "Helår"), "2026-12-15");
  // 8 weeks after Tuesday 20 oktober is in December: Säsong rests, the next visit is the first Tuesday of April.
  assert.equal(nextVisitDay("2026-10-20", 8, "Säsong"), "2027-04-06");
  // A Friday in January moves to the first Friday of April the same year.
  assert.equal(nextVisitDay("2027-01-01", 6, "Säsong"), "2027-04-02");
  // Inside the season nothing moves.
  assert.equal(nextVisitDay("2027-04-05", 8, "Säsong"), "2027-05-31");
  // A Monday customer's April start 2026 is Annandag påsk (6 April): the visit moves to Tuesday.
  assert.equal(nextVisitDay("2025-10-20", 8, "Säsong"), "2026-04-07");
  // Juldagen and annandag jul, then the weekend: Monday 28 December.
  assert.equal(nextVisitDay("2026-12-18", 1, "Helår"), "2026-12-28");
  // A row of visits goes on from the planned days: weekly Thursdays past Kristi himmelsfärd stay Thursdays.
  assert.deepEqual(visitDays("2027-04-29", 1, "Helår", 3, "2000-01-01"), ["2027-05-07", "2027-05-13", "2027-05-20"]);
  // A Saturday Säsong visit pushed by alla helgons dag (31 Oct) to 2 November is out of season: next spring.
  assert.deepEqual(visitDays("2026-10-24", 1, "Säsong", 1, "2000-01-01"), ["2027-04-03"]);
  // Weekly Fridays: långfredag (3 Apr) is pushed to Tuesday 7 Apr, 3 days before Friday 10 Apr: skipped.
  assert.deepEqual(visitDays("2026-03-27", 1, "Helår", 3, "2000-01-01"), ["2026-04-10", "2026-04-17", "2026-04-24"]);
  // Days that have passed (after a pause) are skipped.
  assert.deepEqual(visitDays("2026-10-01", 1, "Helår", 1, "2026-10-20"), ["2026-10-22"]);
});

test("visitsPerYear: whole when close, a range when not", () => {
  assert.equal(visitsPerYear(8, "Helår"), "6–7"); // 6.5
  assert.equal(visitsPerYear(6, "Säsong"), "5"); // 30 / 6
  assert.equal(visitsPerYear(12, "Helår"), "4–5"); // 4.33
  assert.equal(visitsPerYear(4, "Helår"), "13");
});

test("parsePlan: trims, drops doubles, refuses a bad name or interval", () => {
  const form = (fields) => {
    const f = new FormData();
    for (const [k, v] of fields) f.append(k, v);
    return f;
  };
  assert.deepEqual(
    parsePlan(form([["key", "Guld"], ["name", " Platina "], ["interval_weeks", "4"], ["includes", "Utsida"], ["includes", " Utsida"], ["includes", ""]])),
    { key: "Guld", name: "Platina", weeks: 4, includes: ["Utsida"] },
  );
  assert.equal(typeof parsePlan(form([["name", "  "], ["interval_weeks", "4"]])), "string");
  assert.equal(typeof parsePlan(form([["name", "x".repeat(31)], ["interval_weeks", "4"]])), "string");
  assert.equal(typeof parsePlan(form([["name", "Guld"], ["interval_weeks", "0"]])), "string");
  assert.equal(typeof parsePlan(form([["name", "Guld"], ["interval_weeks", "2.5"]])), "string");
  assert.equal(typeof parsePlan(form([["name", "Guld"], ["interval_weeks", "53"]])), "string");
});
