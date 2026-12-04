// @map Tests for Förfrågningar in the dashboard (app/dashboard/actions.ts): a request already handled can never be
// booked again (Bekräfta twice, or by two people), and Avböj needs a login. The login, the database and Next.js
// are stand-ins (mock.module), as in tests/kunder-actions.test.mjs.
import { test, mock } from "node:test";
import assert from "node:assert/strict";

let session = null;
let request = { id: "r1", status: "open" }; // what the database has for the request
let changed = true; // whether Avböj's update found the request still open
const writes = [];

mock.module(new URL("../lib/auth.ts", import.meta.url).href, {
  exports: { getSession: async () => session, getAuth: () => ({}) },
});
mock.module(new URL("../lib/db/index.ts", import.meta.url).href, {
  exports: {
    getDb: () => ({
      select: () => ({ from: () => ({ where: () => ({ get: async () => request }) }) }),
      update: () => ({ set: () => ({ where: () => ({ returning: () => ({ changed }) }) }) }),
    }),
    actorOf: (u) => ({ id: u.id, email: u.email }),
    autoFromHere: () => ({}),
    dbMessage: String,
    isUnique: () => false,
    nextNo: () => 0,
    write: async (_actor, ...queries) => (writes.push(queries), queries.map((q) => (q.changed === false ? [] : [{ id: "r1" }]))),
  },
});
mock.module("next/cache", { exports: { revalidatePath: () => {} } });

const { createBooking, declineRequest } = await import("../app/dashboard/actions.ts");
const staff = { user: { id: "me", email: "me@example.com", role: "staff" } };

const confirm = () => {
  const f = new FormData();
  f.set("customer_id", "new");
  f.set("service_id", "1");
  f.set("starts_at", new Date(Date.now() + 2 * 86400000).toISOString());
  f.set("kind", "engang");
  f.set("request_id", "r1");
  return f;
};

test("Bekräfta: a request already confirmed or declined is refused before anything is saved", async () => {
  session = staff;
  writes.length = 0;
  for (const status of ["confirmed", "declined"]) {
    request = { id: "r1", status };
    assert.equal((await createBooking({ ok: false, message: "" }, confirm())).message, "Förfrågan är redan hanterad.");
  }
  request = undefined; // gone (removed after 30 days)
  assert.equal((await createBooking({ ok: false, message: "" }, confirm())).message, "Förfrågan är redan hanterad.");
  assert.equal(writes.length, 0);
});

test("Avböj: needs a login, then closes the request in one write", async () => {
  writes.length = 0;
  session = null;
  assert.equal((await declineRequest("r1")).message, "Du är inte inloggad.");
  session = staff;
  assert.equal((await declineRequest("r1")).ok, true);
  assert.equal(writes.length, 1);
});

test("Avböj: a request someone else already confirmed says so, not 'avböjd'", async () => {
  session = staff;
  changed = false;
  const r = await declineRequest("r1");
  changed = true;
  assert.equal(r.ok, false);
  assert.equal(r.message, "Förfrågan är redan hanterad.");
});
