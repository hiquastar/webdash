// @map Tests for the public demo: the nightly reset (lib/demoReset.mjs) and the lock on account changes in demo
// mode (lib/demo.ts, app/dashboard/installningar/actions.ts). Run: npm test.
import { test } from "node:test";
import assert from "node:assert/strict";
import { resetStatements } from "@/lib/demoReset.mjs";
import { demoStatements } from "@/lib/demoData.mjs";
import { isDemo } from "@/lib/demo";

test("the reset empties the log with its guard lifted, and puts the guard back before loading data", () => {
  const s = resetStatements();
  const drop = s.indexOf("DROP TRIGGER IF EXISTS audit_log_no_delete;");
  const wipe = s.indexOf("DELETE FROM audit_log;");
  const back = s.findIndex((x) => x.startsWith("CREATE TRIGGER audit_log_no_delete"));
  assert.ok(drop >= 0 && drop < wipe && wipe < back);
  assert.ok(s.indexOf("INSERT INTO audit_context (quiet) VALUES (1);") < s.indexOf("DELETE FROM bookings;"));
  assert.equal(s.at(-1), "DELETE FROM audit_context;");
  // The demo login is never touched.
  assert.ok(!s.some((x) => /\b(user|account|session)\b/i.test(x) && /DELETE|UPDATE/.test(x)));
});

test("the demo data is the same every run, apart from fresh ids", () => {
  const a = demoStatements();
  const b = demoStatements();
  assert.equal(a.jobs, b.jobs);
  assert.ok(a.jobs > 150);
  assert.ok(a.statements.every((x) => !/@(?!example\.com)[a-z0-9.-]+\.[a-z]{2,}/i.test(x) || /@example\.com/.test(x)));
});

test("demo mode follows DEMO=1", () => {
  const before = process.env.DEMO;
  process.env.DEMO = "1";
  assert.equal(isDemo(), true);
  process.env.DEMO = "0";
  assert.equal(isDemo(), false);
  if (before === undefined) delete process.env.DEMO;
  else process.env.DEMO = before;
});
