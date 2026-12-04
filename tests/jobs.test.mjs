// @map Tests for the job helpers that are easy to break without noticing (lib/jobs.ts): the search words that go
// into a database filter, and the week number at the turn of the year. Run: npm test.

import { test } from "node:test";
import assert from "node:assert/strict";
import { DONE_LOCK_DAYS, cleanSearch, income, isLocked, isoWeek, totals } from "../lib/jobs.ts";

test("income: the customer's part plus the RUT/ROT from Skatteverket; totals count done jobs only", () => {
  const rut = { frameless: false, rut: true, rutSek: 1000, lines: [] };
  assert.equal(income({ price_sek: 1000, windows: rut }), 2000);
  assert.equal(income({ price_sek: 500 }), 500); // no windows saved: only what was paid
  const job = (status, windows) => ({ id: status, starts_at: "2026-11-02T08:00:00.000Z", price_sek: 1000, status, windows, customers: null, services: null });
  const t = totals([job("done", rut), job("done", null), job("cancelled", rut)], "2026-11-24");
  assert.equal(t.revenue, 3000);
});

test("cleanSearch: no character that could break the database filter gets through", () => {
  // , ( ) separate and group the parts of a PostgREST .or() filter, " quotes a value, % and * are wildcards.
  assert.equal(cleanSearch('Anna, "x"(y)%*\\:z'), "Anna x y z");
  assert.equal(cleanSearch("  Storgatan   3 "), "Storgatan 3");
  assert.equal(cleanSearch(undefined), "");
  assert.equal(cleanSearch("a".repeat(80)).length, 60); // long text is cut
});

test("isoWeek: the weeks at the turn of the year", () => {
  assert.equal(isoWeek("2026-10-20"), 43);
  assert.equal(isoWeek("2026-12-31"), 53); // 2026 has 53 weeks
  assert.equal(isoWeek("2027-01-01"), 53); // a Friday: still week 53 of 2026
  assert.equal(isoWeek("2027-01-04"), 1);
  assert.equal(isoWeek("2025-12-29"), 1); // a Monday that already belongs to week 1 of 2026
});

test("isLocked: a Klar job can be deleted for 30 Swedish days after its day, then it is closed income", () => {
  const today = "2026-11-15";
  const done = (starts_at) => ({ status: "done", starts_at });
  assert.equal(DONE_LOCK_DAYS, 30);
  assert.equal(isLocked(done("2026-11-15T06:30:00.000Z"), today), false); // today
  assert.equal(isLocked(done("2026-10-16T08:00:00.000Z"), today), false); // exactly 30 days ago: still open
  assert.equal(isLocked(done("2026-10-15T08:00:00.000Z"), today), true); // 31 days ago: locked
  // 23:30 UTC on 15 Oct is already 16 Oct in Sweden (summer time): the Swedish day counts, so still open.
  assert.equal(isLocked(done("2026-10-15T23:30:00.000Z"), today), false);
  // Only Klar jobs lock: an old Bokad or Avbokad job can always be removed.
  assert.equal(isLocked({ status: "confirmed", starts_at: "2025-01-01T08:00:00.000Z" }, today), false);
  assert.equal(isLocked({ status: "cancelled", starts_at: "2025-01-01T08:00:00.000Z" }, today), false);
});
