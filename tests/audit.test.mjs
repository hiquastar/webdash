// @map Tests for the Ändringslogg in words (lib/audit.ts): titles, old -> new values, who, and the exact time.
// Run: npm test.

import { test } from "node:test";
import assert from "node:assert/strict";
import { actorName, describe, groupBySubject, stamp, subjectTitle } from "../lib/audit.ts";
import { kr } from "../lib/pricing.ts"; // the same spaces as the app (Swedish kronor use a no-break space)

// Only what is read on the page: label, old and new (the raw values and field name are for the page's dots).
const plain = (lines) => lines.map(({ label, from, to }) => JSON.parse(JSON.stringify({ label, from, to })));

const row = (more) => ({
  id: 1,
  at: "2026-10-20T12:32:05Z",
  actor_email: "anna@example.com",
  table_name: "bookings",
  action: "update",
  row_id: "b1",
  customer_id: "c1",
  booking_id: "b1",
  label: "Test Testsson",
  subject_at: "2026-10-19T07:30:00Z",
  changes: {},
  ...more,
});

test("describe: a changed job lists old -> new in Swedish words", () => {
  const d = describe(row({ changes: { status: ["in_progress", "done"], price_sek: [1200, 1350], customer_id: ["c1", "c1"] } }));
  assert.equal(d.title, "Ändrade jobb");
  assert.deepEqual(plain(d.lines), [
    { label: "Status", from: "Pågår", to: "Klar" },
    { label: "Pris", from: kr.format(1200), to: kr.format(1350) },
  ]); // ids are not shown
});

test("describe: a new job lists what it was made with, a removed one what it had", () => {
  const made = describe(row({ action: "insert", changes: { status: "confirmed", price_sek: 800, notes: null } }));
  assert.equal(made.title, "Skapade jobb");
  assert.deepEqual(plain(made.lines), [
    { label: "Status", to: "Bokad" },
    { label: "Pris", to: kr.format(800) },
  ]); // an empty note is left out
  const gone = describe(row({ table_name: "customers", action: "delete", changes: { first_name: "Lars", portkod: "" } }));
  assert.equal(gone.title, "Tog bort kund");
  assert.deepEqual(plain(gone.lines), [{ label: "Förnamn", from: "Lars" }]);
});

test("describe: an abonnemang's status, interval and an emptied field", () => {
  const d = describe(row({ table_name: "subscriptions", changes: { status: ["active", "paused"], interval_weeks: [8, 6], paused_on: [null, "2026-10-20"] } }));
  assert.deepEqual(plain(d.lines), [
    { label: "Status", from: "Aktiv", to: "Pausad" },
    { label: "Intervall", from: "var 8:e vecka", to: "var 6:e vecka" },
    { label: "Pausad", from: "tomt", to: "2026-10-20" },
  ]);
});

test("actorName and stamp: who, and the exact Swedish time with seconds", () => {
  assert.equal(actorName("anna.nguyen@example.com"), "Anna");
  assert.equal(actorName(null), "Supabase (admin)");
  assert.match(stamp("2026-10-20T12:32:05Z"), /14:32:05/); // 12:32 UTC is 14:32 in Swedish summer time
});

test("groupBySubject and subjectTitle: one card per job, its changes inside, newest job first", () => {
  const rows = [
    row({ id: 3, row_id: "b1", ref_no: 1042 }),
    row({ id: 2, row_id: "b2", ref_no: 1043, action: "insert" }),
    row({ id: 1, row_id: "b1", ref_no: 1042 }),
  ];
  const groups = groupBySubject(rows);
  assert.deepEqual(groups.map((g) => g.map((r) => r.id)), [[3, 1], [2]]);
  assert.equal(subjectTitle(groups[0][0]), "Jobb #1042");
  assert.equal(subjectTitle({ table_name: "customers", ref_no: null }), "Kund");
});
