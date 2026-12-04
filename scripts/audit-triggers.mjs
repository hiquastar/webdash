// @map Writes the Ändringslogg triggers for D1 from lib/db/schema.ts, so they always match the columns.
// The SQLite version of the old Postgres (Supabase) audit trigger: the same lines, the same secrets hidden.
// Run after a column is added to a logged table, into a new custom migration:
//   npx drizzle-kit generate --custom --name=audit   then   node scripts/audit-triggers.mjs > drizzle/<that file>.sql
// Every run drops and remakes all triggers, so the newest file always holds the whole set.
import { getTableConfig } from "drizzle-orm/sqlite-core";
import * as schema from "../lib/db/schema.ts";

// Logged tables. skip: columns that only make noise. secret: never copied into the log, which nobody can delete,
// only "(dolt)" or empty, so what a deleted customer told us (where they live, how to reach them) is not kept.
// The name stays (the line's label): with the job and its price it is the bookkeeping, kept 7 years by law.
const TABLES = [
  { table: schema.bookings, skip: ["created_at", "job_no"], secret: ["notes"] },
  // customer_no: given by the database right after the insert (drizzle/0001_numbers.sql), never changed by people.
  { table: schema.customers, skip: ["created_at", "name", "customer_no"], secret: ["personnummer", "portkod", "notis", "staff_note", "phone", "email", "address", "postal_code", "city"] },
  { table: schema.subscriptions, skip: [], secret: [] },
  { table: schema.priceItems, skip: ["sort"], secret: [] },
  { table: schema.priceSections, skip: ["sort"], secret: [] },
  { table: schema.plans, skip: ["sort"], secret: [] },
];

const statements = [];
for (const { table, skip, secret } of TABLES) {
  const { name: t, columns } = getTableConfig(table);
  const cols = columns.filter((c) => !skip.includes(c.name));
  const has = (n) => columns.some((c) => c.name === n);

  // One value as JSON: booleans as true/false and JSON columns as JSON (lib/audit.ts reads them that way),
  // a secret as "(dolt)" or null.
  const value = (row, c) => {
    if (secret.includes(c.name)) return `CASE WHEN ${row}.${c.name} IS NULL THEN NULL ELSE '(dolt)' END`;
    if (c.columnType === "SQLiteBoolean") return `json(CASE WHEN ${row}.${c.name} THEN 'true' ELSE 'false' END)`;
    if (c.columnType === "SQLiteTextJson") return `json(${row}.${c.name})`;
    return `${row}.${c.name}`;
  };
  const whole = (row) => `json_object(${cols.map((c) => `'${c.name}', ${value(row, c)}`).join(", ")})`;
  // A change: {"column": [old, new]} for the columns that really changed (the others are removed again).
  const diff =
    `json_remove(json_object(${cols.map((c) => `'${c.name}', json_array(${value("OLD", c)}, ${value("NEW", c)})`).join(", ")}), ` +
    cols.map((c) => `CASE WHEN OLD.${c.name} IS NEW.${c.name} THEN '$.${c.name}' ELSE '$.-' END`).join(", ") +
    ")";

  // The customer the line is about, its readable name and its number.
  const who = (row) => (t === "customers" ? `${row}.id` : has("customer_id") ? `${row}.customer_id` : "NULL");
  const label = (row) =>
    t === "customers" ? `${row}.name` : has("customer_id") ? `(SELECT name FROM customers WHERE id = ${row}.customer_id)` : `${row}.name`;
  const refNo = (row) => (t === "bookings" ? `${row}.job_no` : t === "customers" ? `${row}.customer_no` : "NULL");

  for (const [op, row] of [["insert", "NEW"], ["update", "NEW"], ["delete", "OLD"]]) {
    const changed = op === "update" ? ` AND (${cols.map((c) => `OLD.${c.name} IS NOT NEW.${c.name}`).join(" OR ")})` : "";
    statements.push(`DROP TRIGGER IF EXISTS audit_${t}_${op}`);
    statements.push(`CREATE TRIGGER audit_${t}_${op} AFTER ${op.toUpperCase()} ON ${t}
WHEN coalesce((SELECT quiet FROM audit_context), 0) = 0${changed}
BEGIN
  SELECT RAISE(ABORT, 'Ändringsloggen: okänd användare. Skriv med write() i lib/db/index.ts.') WHERE NOT EXISTS (SELECT 1 FROM audit_context);
  INSERT INTO audit_log (actor, actor_email, auto, table_name, action, row_id, customer_id, booking_id, label, subject_at, changes, ref_no)
  SELECT actor, actor_email, auto, '${t}', '${op}', CAST(${has("id") ? `${row}.id` : `${row}.name`} AS TEXT), ${who(row)},
    ${t === "bookings" ? `${row}.id` : "NULL"}, ${label(row)}, ${t === "bookings" ? `${row}.starts_at` : "NULL"},
    ${op === "update" ? diff : whole(row)}, ${refNo(row)}
  FROM audit_context;
END`);
  }
}
console.log(`-- Made by scripts/audit-triggers.mjs from lib/db/schema.ts. Do not edit by hand: change the script and run it again.\n`);
console.log(statements.join(";\n--> statement-breakpoint\n") + ";");
