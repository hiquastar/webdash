// @map Tests for staff accounts (lib/accountRules.ts): the app's own limits in Konton, and Better Auth's admin
// plugin with the app's exact settings, on a database in memory. Run: npm test.

import { test } from "node:test";
import assert from "node:assert/strict";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { admin } from "better-auth/plugins";
import { ADMIN_OPTIONS, accountChangeProblem } from "../lib/accountRules.ts";

test("accountChangeProblem: the last admin stays admin, nobody spärrar themselves", () => {
  const base = { meId: "me", targetId: "other", otherAdmins: 1 };
  assert.equal(accountChangeProblem({ ...base, role: "staff", otherAdmins: 0 }), "Det måste finnas minst en admin.");
  assert.equal(accountChangeProblem({ ...base, targetId: "me", role: "staff", otherAdmins: 0 }), "Det måste finnas minst en admin.");
  assert.equal(accountChangeProblem({ ...base, role: "staff" }), null); // another admin is left
  assert.equal(accountChangeProblem({ ...base, role: "admin", otherAdmins: 0 }), null);
  assert.equal(accountChangeProblem({ ...base, role: "owner" }), "Ogiltig roll.");
  assert.equal(accountChangeProblem({ ...base, targetId: "me", block: true }), "Du kan inte spärra dig själv.");
  assert.equal(accountChangeProblem({ ...base, block: true }), null);
  assert.equal(accountChangeProblem({ ...base, block: false }), null); // Häv spärr
});

test("accountChangeProblem: never demote another admin; Ta bort konto only for a spärrad staff account", () => {
  const base = { meId: "me", targetId: "other", otherAdmins: 1 };
  assert.equal(accountChangeProblem({ ...base, role: "staff", targetRole: "admin" }), "Du kan inte göra en annan admin till staff.");
  assert.equal(accountChangeProblem({ ...base, targetId: "me", role: "staff", targetRole: "admin" }), null); // step down yourself
  assert.equal(accountChangeProblem({ ...base, role: "admin", targetRole: "staff" }), null);
  assert.equal(accountChangeProblem({ ...base, block: true, targetRole: "admin" }), "Du kan inte spärra en annan admin.");
  assert.equal(accountChangeProblem({ ...base, block: false, targetRole: "admin" }), null); // Häv spärr still works
  assert.equal(accountChangeProblem({ ...base, block: true, targetRole: "staff" }), null);
  assert.equal(accountChangeProblem({ ...base, remove: true, targetRole: "staff", targetBlocked: true }), null);
  assert.equal(accountChangeProblem({ ...base, remove: true, targetRole: "staff", targetBlocked: false }), "Spärra kontot först, ta bort det sedan.");
  assert.equal(accountChangeProblem({ ...base, remove: true, targetRole: "admin", targetBlocked: true }), "En admin kan inte tas bort.");
  assert.equal(accountChangeProblem({ ...base, targetId: "me", remove: true, targetRole: "staff", targetBlocked: true }), "Du kan inte ta bort dig själv.");
});

test("admin plugin as the app sets it up: staff has no admin rights, a spärrad account cannot log in", async () => {
  const db = { user: [], session: [], account: [], verification: [] };
  const auth = betterAuth({
    secret: "a-test-secret-only-for-this-file-0123456789",
    baseURL: "http://localhost:3000",
    database: memoryAdapter(db),
    emailAndPassword: { enabled: true }, // signup on here only, to make the test accounts
    plugins: [admin(ADMIN_OPTIONS)],
    logger: { disabled: true },
  });
  const password = "test-password-123";
  const make = async (email, role) => {
    const { user } = await auth.api.signUpEmail({ body: { email, password, name: email } });
    db.user.find((u) => u.id === user.id).role = role;
    return user.id;
  };
  // Log in and keep the cookie, like a browser would.
  const login = async (email) => {
    const res = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
    return { status: res.status, headers: new Headers({ cookie: res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ") }) };
  };

  const adminId = await make("admin@example.com", "admin");
  const staffId = await make("staff@example.com", "staff");
  assert.equal(db.user.find((u) => u.id === staffId).role, "staff");
  const asAdmin = (await login("admin@example.com")).headers;
  const asStaff = (await login("staff@example.com")).headers;

  // Staff calling the admin API straight (as a hand-made request would): refused every time.
  await assert.rejects(auth.api.setRole({ headers: asStaff, body: { userId: staffId, role: "admin" } }));
  await assert.rejects(auth.api.banUser({ headers: asStaff, body: { userId: adminId } }));
  await assert.rejects(auth.api.listUsers({ headers: asStaff, query: {} }));
  await assert.rejects(auth.api.createUser({ headers: asStaff, body: { email: "x@example.com", name: "X", role: "admin" } }));
  assert.equal(db.user.find((u) => u.id === staffId).role, "staff", "staff could not make itself admin");

  // Admin spärrar staff: logged out everywhere, and cannot log in again.
  await auth.api.banUser({ headers: asAdmin, body: { userId: staffId } });
  assert.equal(db.session.filter((s) => s.userId === staffId).length, 0);
  assert.equal((await login("staff@example.com")).status, 403);
  // Häv spärr: the same password works again.
  await auth.api.unbanUser({ headers: asAdmin, body: { userId: staffId } });
  assert.equal((await login("staff@example.com")).status, 200);

  // Ta bort konto (removeStaff): staff may not, an admin may; the user, their logins and their password go.
  await assert.rejects(auth.api.removeUser({ headers: (await login("staff@example.com")).headers, body: { userId: adminId } }));
  await auth.api.removeUser({ headers: asAdmin, body: { userId: staffId } });
  assert.equal(db.user.some((u) => u.id === staffId), false);
  assert.equal(db.session.some((s) => s.userId === staffId), false);
  assert.equal(db.account.some((a) => a.userId === staffId), false, "the password is gone too");
  assert.equal((await login("staff@example.com")).status, 401);
});
