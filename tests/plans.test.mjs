// @map Tests for the plan lists (lib/plans.ts): the public site gets only the plans saved in Inställningar >
// Abonnemang, and never the built-in Guld, Silver, Brons when the table cannot be read; the dashboard still gets
// those, so it keeps working. The database is a stand-in (mock.module, Node's own), so this runs without D1.
import { test, mock } from "node:test";
import assert from "node:assert/strict";

let rows = null; // what the plans table answers; null: the table cannot be read

mock.module(new URL("../lib/db/index.ts", import.meta.url).href, {
  exports: {
    getDb: () => ({
      select: () => ({
        from: () => ({
          orderBy: async () => {
            if (!rows) throw new Error("D1 is down");
            return rows;
          },
        }),
      }),
    }),
  },
});

const { loadPlans, loadSitePlans } = await import("../lib/plans.ts");

test("loadSitePlans: the plans saved in Inställningar, as they are", async () => {
  rows = [{ name: "Varje månad", interval_weeks: 4, includes: ["Utsida"] }];
  assert.deepEqual(await loadSitePlans(), [{ name: "Varje månad", weeks: 4, includes: ["Utsida"] }]);
});

test("loadSitePlans: an unreadable table gives no plans at all, never the built-in ones", async () => {
  rows = null;
  assert.deepEqual(await loadSitePlans(), []);
  // The dashboard's loadPlans still falls back to the built-in plans, and says so.
  const { plans, fromDb } = await loadPlans();
  assert.equal(fromDb, false);
  assert.ok(plans.length > 0);
});
