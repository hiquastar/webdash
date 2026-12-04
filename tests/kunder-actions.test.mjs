// @map Tests for Ta bort kund (deleteCustomer) and Ta bort för gott in the Papperskorg (purgeTrash), app/dashboard/actions.ts: only an admin gets past the door, a
// customer with Klar or Pågår jobs is refused, and a refused delete never reaches the database. The login, the
// database and Next.js are stand-ins (mock.module, Node's own), so this runs in npm test without D1.
import { test, mock } from "node:test";
import assert from "node:assert/strict";

let session = null; // who is "logged in" for the next call
let worked = 0; // what the database answers to "how many Klar or Pågår jobs"
const writes = []; // the batches that got through, each a list of queries

mock.module(new URL("../lib/auth.ts", import.meta.url).href, {
  exports: { getSession: async () => session, getAuth: () => ({}) },
});
mock.module(new URL("../lib/db/index.ts", import.meta.url).href, {
  exports: {
    getDb: () => ({
      select: () => ({ from: () => ({ where: () => Promise.resolve([{ n: worked }]) }) }),
      delete: (table) => ({ where: () => ({ table }) }),
    }),
    actorOf: (u) => ({ actor: u.id }),
    autoFromHere: () => ({}),
    dbMessage: String,
    isUnique: () => false,
    nextNo: () => 0,
    write: async (_actor, ...queries) => {
      writes.push(queries);
      return [];
    },
  },
});
mock.module("next/cache", { exports: { revalidatePath: () => {} } });

const { deleteCustomer, purgeTrash } = await import("../app/dashboard/actions.ts");
const as = (role) => ({ user: { id: "me", email: "me@example.com", role } });

test("Ta bort kund: not logged in, staff, and a customer with Klar jobs never reach the database", async () => {
  writes.length = 0;
  session = null;
  assert.equal((await deleteCustomer("kund-1")).message, "Du är inte inloggad.");
  session = as("staff");
  assert.equal((await deleteCustomer("kund-1")).message, "Bara en admin kan ta bort en kund.");
  session = as("admin");
  worked = 2;
  const refused = await deleteCustomer("kund-1");
  assert.equal(refused.ok, false);
  assert.match(refused.message, /2 klara eller pågående jobb/);
  assert.deepEqual(writes, [], "nothing was deleted");
});

test("Ta bort kund: an admin removes a customer made by mistake, jobs and abonnemang in the same batch", async () => {
  writes.length = 0;
  session = as("admin");
  worked = 0;
  const r = await deleteCustomer("kund-1");
  assert.equal(r.ok, true);
  assert.equal(writes.length, 1, "one batch: all or nothing");
  assert.equal(writes[0].length, 3, "jobs, abonnemang, customer");
});

test("Ta bort för gott (Papperskorg): only an admin, one row, one batch", async () => {
  writes.length = 0;
  session = null;
  assert.equal((await purgeTrash(7)).message, "Du är inte inloggad.");
  session = as("staff");
  assert.equal((await purgeTrash(7)).message, "Bara en admin kan tömma papperskorgen.");
  assert.deepEqual(writes, [], "staff never reach the database");
  session = as("admin");
  assert.equal((await purgeTrash(7)).ok, true);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].length, 1, "only the trash row");
});
