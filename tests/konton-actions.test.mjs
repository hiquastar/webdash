// @map Tests for the Konton Server Actions (app/dashboard/installningar/actions.ts): only an admin gets past the
// door, and refused changes never reach Better Auth. The login, the database and Next.js are stand-ins
// (mock.module, Node's own), so this runs in npm test without D1. Run: npm test.

import { test, mock } from "node:test";
import assert from "node:assert/strict";

let session = null; // who is "logged in" for the next call
let admins = []; // what the database answers to "other admins who can still log in"
let target = { role: "staff", banned: false }; // the account being changed, as the database has it
const called = []; // the Better Auth admin calls that got through
const writes = []; // the database writes that got through (write() in lib/db)
const fakeAuth = { api: new Proxy({}, { get: (_, name) => async () => (called.push(name), {}) }) };

mock.module(new URL("../lib/auth.ts", import.meta.url).href, {
  exports: { getSession: async () => session, getAuth: () => fakeAuth },
});
mock.module(new URL("../lib/db/index.ts", import.meta.url).href, {
  exports: {
    // where(): awaited for the list of other admins, .get() for the one account being changed.
    getDb: () => ({
      select: () => ({ from: () => ({ where: () => Object.assign(Promise.resolve(admins), { get: async () => target }) }) }),
      insert: () => ({ values: () => ({ onConflictDoUpdate: () => ({}) }) }), // the settings upsert
    }),
    actorOf: () => ({}),
    dbMessage: String,
    isInUse: () => false,
    isUnique: () => false,
    write: async (...args) => (writes.push(args), []),
  },
});
mock.module("next/headers", { exports: { headers: async () => new Headers(), cookies: async () => ({}) } });
mock.module("next/cache", { exports: { revalidatePath: () => {} } });

const { addStaff, removeStaff, saveCompanySettings, saveRequestSettings, setStaffBlocked, setStaffRole } = await import("../app/dashboard/installningar/actions.ts");

const as = (role) => ({ user: { id: "me", email: "me@example.com", role } });
const newPerson = () => {
  const form = new FormData();
  form.set("name", "Ny Person");
  form.set("email", "ny@example.com");
  form.set("role", "admin");
  return form;
};
const empty = { ok: false, message: "" };

test("Konton actions: not logged in and staff are stopped at the door, before Better Auth", async () => {
  for (const [who, reason] of [[null, "Du är inte inloggad."], [as("staff"), "Bara en admin kan ändra det här."]]) {
    session = who;
    called.length = 0;
    admins = [{ id: "other" }];
    assert.equal((await addStaff(empty, newPerson())).message, reason);
    assert.equal((await setStaffRole("x", "admin")).message, reason);
    assert.equal((await setStaffBlocked("x", true)).message, reason);
    assert.equal((await removeStaff("x")).message, reason);
    assert.deepEqual(called, [], "nothing reached Better Auth");
  }
});

test("Konton actions: an admin gets through, but never past the app's own limits", async () => {
  session = as("admin");
  called.length = 0;

  admins = []; // nobody else: the last admin
  assert.equal((await setStaffRole("me", "staff")).message, "Det måste finnas minst en admin.");
  assert.equal((await setStaffBlocked("me", true)).message, "Du kan inte spärra dig själv.");
  assert.equal((await setStaffRole("x", "owner")).message, "Ogiltig roll.");
  const bad = newPerson();
  bad.set("email", "inte-en-epost");
  assert.equal((await addStaff(empty, bad)).message, "Skriv en riktig e-post.");
  assert.deepEqual(called, [], "refused changes never reach Better Auth");

  admins = [{ id: "other" }];
  assert.equal((await setStaffRole("me", "staff")).ok, true);
  assert.equal((await setStaffBlocked("x", true)).ok, true);
  assert.equal((await addStaff(empty, newPerson())).ok, true);
  // The new person gets the e-mail to choose a password right after the account is made.
  assert.deepEqual(called, ["setRole", "banUser", "createUser", "requestPasswordReset"]);
});

test("Konton actions: another admin cannot be demoted; Ta bort konto only after Spärra, as the database has it", async () => {
  session = as("admin");
  admins = [{ id: "other" }];
  called.length = 0;

  target = { role: "admin", banned: false };
  assert.equal((await setStaffRole("x", "staff")).message, "Du kan inte göra en annan admin till staff.");
  assert.equal((await setStaffBlocked("x", true)).message, "Du kan inte spärra en annan admin.");
  target = { role: "staff", banned: false };
  assert.equal((await removeStaff("x")).message, "Spärra kontot först, ta bort det sedan.");
  target = { role: "admin", banned: true };
  assert.equal((await removeStaff("x")).message, "En admin kan inte tas bort.");
  target = undefined;
  assert.equal((await removeStaff("x")).message, "Kontot finns inte längre. Ladda om sidan.");
  assert.deepEqual(called, [], "refused changes never reach Better Auth");

  target = { role: "staff", banned: true };
  assert.equal((await removeStaff("x")).ok, true);
  assert.deepEqual(called, ["removeUser"]);
  target = { role: "staff", banned: false }; // back to the default for the other tests
});

test("Förfrågningar settings: only an admin, a real e-mail, an SMS sender of 3 to 11 letters or a +46 number", async () => {
  const form = (email, sender) => {
    const f = new FormData();
    f.set("request_email", email);
    f.set("sms_sender", sender);
    return f;
  };
  session = as("staff");
  assert.equal((await saveRequestSettings(null, form("a@example.com", "Demo"))).message, "Bara en admin kan ändra det här.");
  session = as("admin");
  assert.equal((await saveRequestSettings(null, form("inte-en-epost", "Demo"))).ok, false);
  assert.equal((await saveRequestSettings(null, form("a@example.com", "Demo Fönsterputs"))).ok, false);
  assert.equal((await saveRequestSettings(null, form("a@example.com", "Demo"))).ok, true);
  assert.equal((await saveRequestSettings(null, form("a@example.com", "+46701234567"))).ok, true);
  assert.equal((await saveRequestSettings(null, form("a@example.com", ""))).ok, true); // no SMS
});

test("Företagsuppgifter: only an admin, every field checked, a refused save writes nothing, Facebook, Instagram and TikTok may be empty", async () => {
  const form = (change = {}) => {
    const f = new FormData();
    const v = {
      phone: "070-174 06 00", email: "info@example.com", street: "Storgatan 3", postcode: "252 25", city: "Helsingborg",
      orgNr: "000000-0000", google: "https://example.com/reviews", facebook: "", instagram: "", tiktok: "", ...change,
    };
    for (const [k, x] of Object.entries(v)) f.set(k, x);
    return f;
  };
  writes.length = 0;
  session = as("staff");
  assert.equal((await saveCompanySettings(null, form())).message, "Bara en admin kan ändra det här.");
  session = as("admin");
  assert.equal((await saveCompanySettings(null, form({ phone: "12345" }))).ok, false);
  assert.equal((await saveCompanySettings(null, form({ orgNr: "0000000000" }))).ok, false);
  assert.equal((await saveCompanySettings(null, form({ google: "http://share.google/abc" }))).ok, false);
  assert.equal((await saveCompanySettings(null, form({ tiktok: "tiktok.com/@demo" }))).ok, false);
  assert.equal((await saveCompanySettings(null, form({ facebook: "javascript:alert(1)" }))).ok, false);
  assert.equal(writes.length, 0, "a refused save writes nothing");
  assert.equal((await saveCompanySettings(null, form())).ok, true); // Facebook, Instagram and TikTok empty: fine
  assert.equal(writes.length, 1, "one batch for all the fields");
});
