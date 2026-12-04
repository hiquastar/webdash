// @map Tests for the rules the database itself keeps (the SQL triggers in drizzle/*.sql), run on a real SQLite in
// memory with every migration applied in the order of drizzle/meta/_journal.json, as D1 applies them. The other
// tests stand in for D1, so without this file a migration could break a trigger and nothing would notice.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const dir = new URL("../drizzle/", import.meta.url);
const journal = JSON.parse(readFileSync(new URL("meta/_journal.json", dir), "utf8"));

function fresh() {
  const db = new DatabaseSync(":memory:");
  for (const { tag } of journal.entries) db.exec(readFileSync(new URL(`${tag}.sql`, dir), "utf8"));
  db.exec("INSERT INTO services (id, name, price_sek) VALUES (99, 'Test', 0)");
  return db;
}
const iso = (daysAgo) => new Date(Date.now() - daysAgo * 86_400_000).toISOString();
const as = (db, email) => (db.exec("DELETE FROM audit_context"), db.prepare("INSERT INTO audit_context (actor_email) VALUES (?)").run(email));
const customer = (db, id = "c1") =>
  db.prepare("INSERT INTO customers (id, name, first_name, last_name, address, phone) VALUES (?, 'Anna Svensson', 'Anna', 'Svensson', 'Storgatan 3', '0701234567')").run(id);
const job = (db, id, status, startsAt) =>
  db.prepare("INSERT INTO bookings (id, customer_id, service_id, starts_at, price_sek, status) VALUES (?, 'c1', 99, ?, 500, ?)").run(id, startsAt, status);

test("a write without a known person is refused (write() in lib/db/index.ts sets one)", () => {
  const db = fresh();
  assert.throws(() => customer(db), /okänd användare/);
});

test("the Ändringslogg keeps the name but hides address, phone and the rest", () => {
  const db = fresh();
  as(db, "anna@example.com");
  customer(db);
  db.prepare("UPDATE customers SET address = 'Lillgatan 5' WHERE id = 'c1'").run();
  const lines = db.prepare("SELECT label, changes FROM audit_log WHERE table_name = 'customers'").all();
  assert.equal(lines.length, 2);
  assert.equal(lines[0].label, "Anna Svensson");
  const all = lines.map((l) => l.changes).join(" ");
  for (const secret of ["Storgatan", "Lillgatan", "0701234567"]) assert.equal(all.includes(secret), false, secret);
  assert.match(all, /\(dolt\)/);
});

test("the log can be neither changed nor deleted", () => {
  const db = fresh();
  as(db, "anna@example.com");
  customer(db);
  assert.throws(() => db.exec("UPDATE audit_log SET label = 'x'"));
  assert.throws(() => db.exec("DELETE FROM audit_log"));
});

test("a customer with a job cannot be deleted; a Klar job older than a month cannot either", () => {
  const db = fresh();
  as(db, "anna@example.com");
  customer(db);
  job(db, "old", "done", iso(40));
  job(db, "new", "done", iso(5));
  assert.throws(() => db.exec("DELETE FROM customers WHERE id = 'c1'"), /kan inte tas bort/);
  assert.throws(() => db.exec("DELETE FROM bookings WHERE id = 'old'"), /intäkt/);
  db.exec("DELETE FROM bookings WHERE id = 'new'"); // within the month: a mistake can still be undone
});

test("job numbers start at 1001 and count up", () => {
  const db = fresh();
  as(db, "anna@example.com");
  customer(db);
  job(db, "a", "confirmed", iso(-1));
  job(db, "b", "confirmed", iso(-2));
  assert.deepEqual(db.prepare("SELECT job_no FROM bookings ORDER BY job_no").all().map((r) => r.job_no), [1001, 1002]);
});
