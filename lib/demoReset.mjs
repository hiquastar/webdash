// @map The nightly reset of the public demo: everything visitors changed is wiped and the made-up data
// (lib/demoData.mjs) is loaded again, with dates that follow today. Run by the cron in worker.ts
// (wrangler.jsonc "triggers"), and by `npm run db:reset:local` to try it. The demo login stays as it is:
// demo mode never lets anyone change it (lib/demo.ts).
import { demoStatements } from "@/lib/demoData.mjs";

const AUDIT_NO_DELETE = `CREATE TRIGGER audit_log_no_delete BEFORE DELETE ON audit_log
BEGIN
  SELECT RAISE(ABORT, 'Ändringsloggen kan inte ändras eller raderas.');
END;`;

export function resetStatements() {
  const { statements } = demoStatements();
  return [
    // quiet: the wipe itself is not written to the Ändringslogg, and the guards on Klar jobs let it through.
    "DELETE FROM audit_context;",
    "INSERT INTO audit_context (quiet) VALUES (1);",
    "DELETE FROM trash;",
    "DELETE FROM booking_requests;",
    "DELETE FROM bookings;",
    "DELETE FROM subscriptions;",
    "DELETE FROM customers;",
    "DELETE FROM price_items;",
    "DELETE FROM price_sections;",
    "DELETE FROM plans;",
    "DELETE FROM settings;",
    "UPDATE counters SET last = 1000;",
    // The log refuses every delete (drizzle/0001_numbers.sql). Only here, for the demo: lift the guard, empty the
    // log, put the guard back, all in the same batch (all or nothing).
    "DROP TRIGGER IF EXISTS audit_log_no_delete;",
    "DELETE FROM audit_log;",
    AUDIT_NO_DELETE,
    ...statements,
  ];
}

// db: the D1 binding (env.DB). One batch: if any statement fails, nothing changes.
export async function resetDemo(db) {
  await db.batch(resetStatements().map((s) => db.prepare(s)));
}
