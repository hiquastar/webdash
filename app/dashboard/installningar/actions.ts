"use server";
// @map Server Actions for Inställningar: the light/dark choice (a cookie) and the window price list (Prislista:
// its tabs and rows, each row with its own RUT share), the abonnemang plans (savePlan) and Konto (saveAccount).

import { cookies, headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { and, eq, inArray, isNull, ne, or } from "drizzle-orm";
import { getAuth, getSession } from "@/lib/auth";
import { accountChangeProblem } from "@/lib/accountRules";
import { DEMO_LOCKED, isDemo } from "@/lib/demo";
import { actorOf, dbMessage, getDb, isInUse, isUnique, write } from "@/lib/db";
import { plans, priceItems, priceSections, settings, user } from "@/lib/db/schema";
import { TRAVEL, parsePriceRows, parsePriceTabs } from "@/lib/pricing";
import { parsePlan } from "@/lib/customers";
import { senderOk } from "@/lib/settings";
import { COMPANY_KEYS, linkOk, orgNrOk } from "@/lib/company";
import { ACCOUNT_FIELDS, RULES, accountRule, cleanPersonnummer, cleanPhone, fullName, splitName, type AccountField } from "@/lib/customerRules";
import type { FormState } from "@/app/dashboard/actions";

const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

export async function setTheme(theme: string) {
  // Never trust the browser: only accept the three known values.
  if (!THEMES.includes(theme as Theme)) return;

  const store = await cookies();
  if (theme === "system") {
    // No cookie means "follow the device", see app/dashboard/layout.tsx.
    store.delete("theme");
  } else {
    store.set("theme", theme, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365, // one year
      sameSite: "lax",
      httpOnly: true, // only the server reads it, so page scripts cannot touch it
    });
  }
  // No revalidatePath: the page has already switched its look in the browser (ThemeToggle, ThemePicker), and
  // setting a cookie in a Server Action already refreshes the current page. Reloading every dashboard read for a
  // colour change only made the tap slow.
}

// Konto: the logged in staff member's own name, phone and address, on their user row (lib/db/schema.ts).
// The sidebar shows the full name (user.name).
export async function saveAccount(_prev: FormState, form: FormData): Promise<FormState> {
  if (isDemo()) return { ok: false, message: DEMO_LOCKED };
  const session = await getSession();
  if (!session) return { ok: false, message: "Du är inte inloggad." };
  const db = getDb();
  // The details as they are now in the table, not the session's copy.
  const me = await db.select().from(user).where(eq(user.id, session.user.id)).get().catch((e) => `Kunde inte läsa kontot: ${dbMessage(e)}`);
  if (typeof me === "string") return { ok: false, message: me };
  if (!me) return { ok: false, message: "Du är inte inloggad." };

  // Only the fields the panel sent (Namn, Telefon or Adress) change; the rest stay as saved now. So a change made
  // on the other phone or computer in the meantime is not written back with an old value.
  // A name without förnamn and efternamn yet (set by scripts/add-staff.mjs) is split to start from.
  const split = splitName(me.name);
  const now: Record<AccountField, string> = {
    first_name: me.first_name || split.first,
    last_name: me.last_name || split.last,
    personnummer: me.personnummer ?? "",
    phone: me.phone ?? "",
    address: me.address ?? "",
    postal_code: me.postal_code ?? "",
    city: me.city ?? "",
  };
  const v = Object.fromEntries(ACCOUNT_FIELDS.map((k) => [k, form.has(k) ? String(form.get(k) ?? "").trim() : now[k]])) as Record<AccountField, string>;
  // Never trust the browser: the same checks as the form (lib/customerRules.ts).
  // Only the fields this panel sent: a login with no name yet must still be able to save its phone (the Telefon
  // panel has no name field to fix), and an old value that breaks today's rule must not block another panel.
  for (const k of ACCOUNT_FIELDS) {
    if (!form.has(k)) continue;
    const problem = accountRule(k, v[k]);
    if (problem) return { ok: false, message: problem };
  }
  try {
    await db
      .update(user)
      .set({
        ...v,
        personnummer: v.personnummer ? cleanPersonnummer(v.personnummer) : null, // always 12 digits, as a customer's
        phone: v.phone ? cleanPhone(v.phone) : "",
        postal_code: v.postal_code.replace(/\s/g, ""),
        name: fullName(v.first_name, v.last_name) || me.name, // the name may not be empty (Better Auth needs one)
        updatedAt: new Date(),
      })
      .where(eq(user.id, me.id));
  } catch (e) {
    return { ok: false, message: `Kunde inte spara: ${dbMessage(e)}` };
  }
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Sparat." };
}

// Saves the Prislista: the tabs (renamed, new, removed) and the rows (each with its RUT share).
// Rows are changed, added, hidden (active, can be shown again) or deleted with the bin (pencil mode),
// and old jobs keep their own copy of names and prices anyway. A tab taken away takes its rows with it.
// Everything is saved in one batch: all of it or nothing (write() in lib/db/index.ts).
export async function savePriceList(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session) return { ok: false, message: "Du är inte inloggad." };

  // Never trust the browser: every tab and every row are checked again (lib/pricing.ts, tested).
  const tabs = parsePriceTabs(form);
  if (typeof tabs === "string") return { ok: false, message: tabs };
  const kept = tabs.filter((t) => !t.remove);
  const rows = parsePriceRows(form, new Map(kept.map((t) => [t.key, t.name])));
  if (typeof rows === "string") return { ok: false, message: rows };

  // A tab or row someone else renamed or removed meanwhile: say so, instead of saving over a list that changed.
  const db = getDb();
  const now = await Promise.all([
    db.select({ name: priceSections.name }).from(priceSections),
    db.select({ id: priceItems.id }).from(priceItems),
  ]).catch((e) => `Kunde inte läsa prislistan: ${dbMessage(e)}`);
  if (typeof now === "string") return { ok: false, message: now };
  const [tabNow, rowNow] = now;
  const tabExists = new Set(tabNow.map((t) => t.name));
  const rowExists = new Set(rowNow.map((r) => r.id));
  const renamed = kept.filter((t) => !t.key.startsWith("new:") && t.key !== t.name);
  const lostTab = renamed.find((t) => !tabExists.has(t.key));
  if (lostTab) return { ok: false, message: `Fliken ${lostTab.key} finns inte längre (ändrad av någon annan?). Ladda om sidan.` };
  const lostRow = rows.find((r) => r.id !== null && !rowExists.has(r.id));
  if (lostRow) return { ok: false, message: `Raden ${lostRow.name} finns inte längre (ändrad av någon annan?). Ladda om sidan.` };

  // Rows taken away with the bin. Safe for old jobs and abonnemang: they keep their own copy (the windows column).
  const gone = form
    .getAll("remove_row")
    .map(String)
    .filter((v) => /^\d+$/.test(v))
    .map(Number);
  // New rows without an id: the database gives them one.
  const inserts = rows.filter((r) => r.id === null).map((r) => ({ ...r, id: undefined }));
  try {
    await write(
      actorOf(session.user),
      // 1. Tabs: a new name first (the rows follow by themselves: on update cascade), then every tab's place and
      //    "utan fönsterram", and new tabs are made.
      ...renamed.map((t) => db.update(priceSections).set({ name: t.name }).where(eq(priceSections.name, t.key))),
      ...kept.map((t) =>
        db
          .insert(priceSections)
          .values({ name: t.name, sort: t.sort, frames: t.frames })
          .onConflictDoUpdate({ target: priceSections.name, set: { sort: t.sort, frames: t.frames } }),
      ),
      // 2. Rows: changed ones, then new ones.
      ...rows.flatMap((r) => (r.id === null ? [] : [db.update(priceItems).set({ ...r, id: undefined }).where(eq(priceItems.id, r.id))])),
      ...(inserts.length ? [db.insert(priceItems).values(inserts)] : []),
      // 3. Rows taken away, then tabs taken away together with all their rows (the form asked first).
      // Never a Resa row: the zones are fixed (zone n is the n-th row, lib/travel.ts); the form shows no bin there.
      ...(gone.length ? [db.delete(priceItems).where(and(inArray(priceItems.id, gone), ne(priceItems.section, TRAVEL)))] : []),
      ...tabs
        .filter((t) => t.remove)
        .flatMap((t) => [db.delete(priceItems).where(eq(priceItems.section, t.key)), db.delete(priceSections).where(eq(priceSections.name, t.key))]),
    );
  } catch (e) {
    if (isUnique(e)) return { ok: false, message: "Två flikar kan inte ha samma namn." };
    return { ok: false, message: `Kunde inte spara prislistan: ${dbMessage(e)}` };
  }

  // Ny bokning and the abonnemang form get the new prices.
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Prislistan är sparad ✓" };
}

// Saves one abonnemang plan (PlanList): a change, a new plan, or remove=1 to take it away.
// A new name follows to every abonnemang by itself (on update cascade, lib/db/schema.ts). A new interval or
// Ingår is only for abonnemang started after it: running ones keep their own (each has its own copy).
export async function savePlan(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session) return { ok: false, message: "Du är inte inloggad." };
  const db = getDb();
  const actor = actorOf(session.user);
  const now = await db.select({ name: plans.name, sort: plans.sort }).from(plans).catch((e) => `Kunde inte läsa planerna: ${dbMessage(e)}`);
  if (typeof now === "string") return { ok: false, message: now };
  const exists = (name: string) => now.some((p) => p.name === name);

  if (form.get("remove") === "1") {
    const name = String(form.get("key") ?? "");
    // At least one plan stays, or no abonnemang could be booked.
    if (now.length <= 1) return { ok: false, message: "Den sista planen kan inte tas bort." };
    if (!exists(name)) return { ok: false, message: `${name} finns inte längre (ändrad av någon annan?). Ladda om sidan.` };
    try {
      await write(actor, db.delete(plans).where(eq(plans.name, name)));
    } catch (e) {
      // An abonnemang (also an ended one) still points at the plan, so the database keeps it.
      if (isInUse(e)) return { ok: false, message: `${name} används av abonnemang (även uppsagda) och kan inte tas bort.` };
      return { ok: false, message: `Kunde inte ta bort ${name}: ${dbMessage(e)}` };
    }
    revalidatePath("/dashboard", "layout");
    return { ok: true, message: `${name} är borttagen ✓` };
  }

  // Never trust the browser: checked again here (lib/customers.ts, tested).
  const plan = parsePlan(form);
  if (typeof plan === "string") return { ok: false, message: plan };
  const row = { name: plan.name, interval_weeks: plan.weeks, includes: plan.includes };
  // A plan renamed or removed meanwhile: nothing is saved.
  if (plan.key && !exists(plan.key)) return { ok: false, message: `${plan.key} finns inte längre (ändrad av någon annan?). Ladda om sidan.` };
  try {
    await write(
      actor,
      plan.key
        ? db.update(plans).set(row).where(eq(plans.name, plan.key))
        : db.insert(plans).values({ ...row, sort: Math.max(-1, ...now.map((p) => p.sort)) + 1 }), // a new plan goes last
    );
  } catch (e) {
    if (isUnique(e)) return { ok: false, message: `Det finns redan en plan som heter ${plan.name}.` };
    return { ok: false, message: `Kunde inte spara ${plan.name}: ${dbMessage(e)}` };
  }

  revalidatePath("/dashboard", "layout");
  return { ok: true, message: `${plan.name} är sparad ✓` };
}

// ---- Konton (Inställningar): only an admin. Better Auth's admin plugin does the work (lib/auth.ts) and checks
// the role again; these add the app's own rules and Swedish answers. ----

// The logged in admin, or why not.
async function adminOnly() {
  const session = await getSession();
  if (!session) return "Du är inte inloggad.";
  if (session.user.role !== "admin") return "Bara en admin kan ändra det här.";
  return session;
}
// Admins who can still log in, apart from one: the company must never lock itself out.
async function otherAdmins(except: string) {
  const rows = await getDb()
    .select({ id: user.id })
    .from(user)
    .where(and(eq(user.role, "admin"), ne(user.id, except), or(isNull(user.banned), eq(user.banned, false))));
  return rows.length;
}
const authMessage = (e: unknown, what: string) => {
  const text = e instanceof Error ? e.message : String(e);
  return /already exists/i.test(text) ? "Det finns redan ett konto med den e-posten." : `${what}: ${text}`;
};

// A new staff member or admin. No password passes through here: they get an e-mail with a link to choose one.
export async function addStaff(_prev: FormState, form: FormData): Promise<FormState> {
  if (isDemo()) return { ok: false, message: DEMO_LOCKED };
  const me = await adminOnly();
  if (typeof me === "string") return { ok: false, message: me };
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const name = String(form.get("name") ?? "").trim();
  const role = form.get("role") === "admin" ? "admin" : "staff";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, message: "Skriv en riktig e-post." };
  if (!name || name.length > 80) return { ok: false, message: "Skriv personens namn." };
  const auth = getAuth();
  try {
    await auth.api.createUser({ headers: await headers(), body: { email, name, role: role as "admin" } });
  } catch (e) {
    return { ok: false, message: authMessage(e, "Kunde inte lägga till kontot") };
  }
  revalidatePath("/dashboard/installningar/konton");
  try {
    await auth.api.requestPasswordReset({ body: { email, redirectTo: "/login" } });
  } catch {
    return { ok: true, message: `${name} är tillagd, men e-posten kunde inte skickas. Be personen trycka Glömt lösenord på inloggningen.` };
  }
  return { ok: true, message: `${name} är tillagd ✓ En länk för att välja lösenord är skickad till ${email}.` };
}

// Admin or staff. The last admin cannot be made staff.
export async function setStaffRole(userId: string, role: string): Promise<FormState> {
  if (isDemo()) return { ok: false, message: DEMO_LOCKED };
  const me = await adminOnly();
  if (typeof me === "string") return { ok: false, message: me };
  const target = await accountOf(userId);
  if (!target) return GONE;
  const problem = accountChangeProblem({ meId: me.user.id, targetId: userId, role, targetRole: target.role, otherAdmins: await otherAdmins(userId) });
  if (problem) return { ok: false, message: problem };
  try {
    await getAuth().api.setRole({ headers: await headers(), body: { userId, role: role as "admin" } });
  } catch (e) {
    return { ok: false, message: authMessage(e, "Kunde inte ändra rollen") };
  }
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: role === "admin" ? "Nu admin ✓" : "Nu staff ✓" };
}

// Spärra: cannot log in any more and is logged out on every device at once (a lost phone, someone who left).
// Their jobs and their lines in the Ändringslogg stay. Häv spärr: can log in again with the same password.
export async function setStaffBlocked(userId: string, blocked: boolean): Promise<FormState> {
  if (isDemo()) return { ok: false, message: DEMO_LOCKED };
  const me = await adminOnly();
  if (typeof me === "string") return { ok: false, message: me };
  const target = await accountOf(userId);
  if (!target) return GONE;
  const problem = accountChangeProblem({ meId: me.user.id, targetId: userId, block: blocked, targetRole: target.role, otherAdmins: 1 });
  if (problem) return { ok: false, message: problem };
  try {
    const auth = getAuth();
    const h = await headers();
    if (blocked) await auth.api.banUser({ headers: h, body: { userId, banReason: `Spärrad av ${me.user.email}` } });
    else await auth.api.unbanUser({ headers: h, body: { userId } });
  } catch (e) {
    return { ok: false, message: authMessage(e, "Kunde inte ändra kontot") };
  }
  revalidatePath("/dashboard/installningar/konton");
  return { ok: true, message: blocked ? "Spärrat ✓ Utloggad överallt." : "Spärren är hävd ✓" };
}

// Ta bort konto: a staff account that is spärrad, for good (made by mistake, or someone who left: GDPR).
// Better Auth removes the user with their sessions and password. Jobs, customers and the Ändringslogg stay;
// the log lines keep the person's e-mail as text. Rules in lib/accountRules.ts (tested).
export async function removeStaff(userId: string): Promise<FormState> {
  if (isDemo()) return { ok: false, message: DEMO_LOCKED };
  const me = await adminOnly();
  if (typeof me === "string") return { ok: false, message: me };
  const target = await accountOf(userId);
  if (!target) return GONE;
  const problem = accountChangeProblem({ meId: me.user.id, targetId: userId, remove: true, targetRole: target.role, targetBlocked: !!target.banned, otherAdmins: 1 });
  if (problem) return { ok: false, message: problem };
  try {
    await getAuth().api.removeUser({ headers: await headers(), body: { userId } });
  } catch (e) {
    return { ok: false, message: authMessage(e, "Kunde inte ta bort kontot") };
  }
  revalidatePath("/dashboard/installningar/konton");
  return { ok: true, message: "Kontot är borttaget ✓" };
}

// The account being changed, as saved now (not what the browser says it is). undefined: it is gone.
const accountOf = (userId: string) => getDb().select({ role: user.role, banned: user.banned }).from(user).where(eq(user.id, userId)).get();
const GONE: FormState = { ok: false, message: "Kontot finns inte längre. Ladda om sidan." };

// Inställningar > Förfrågningar (admin): where the site's booking requests are e-mailed, and the SMS sender.
export async function saveRequestSettings(_prev: FormState, form: FormData): Promise<FormState> {
  const me = await adminOnly();
  if (typeof me === "string") return { ok: false, message: me };
  const email = String(form.get("request_email") ?? "").trim();
  const sender = String(form.get("sms_sender") ?? "").trim();
  const bad = RULES.email(email);
  if (bad) return { ok: false, message: bad };
  if (!senderOk(sender)) return { ok: false, message: "Avsändaren: 3 till 11 bokstäver eller siffror (t.ex. Demo), eller ett nummer +46..." };
  const db = getDb();
  const save = (key: string, value: string) =>
    db.insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value } });
  try {
    await write(actorOf(me.user), save("request_email", email), save("sms_sender", sender));
  } catch (e) {
    return { ok: false, message: `Kunde inte spara: ${dbMessage(e)}` };
  }
  revalidatePath("/dashboard/installningar/forfragningar");
  return { ok: true, message: "Sparat ✓" };
}

// Inställningar > Företagsuppgifter (admin): the phone, e-mail, address, org.nr and Google link on the public site.
// Checked with the same rules as a customer's details; every field is needed, so the site never shows a blank.
export async function saveCompanySettings(_prev: FormState, form: FormData): Promise<FormState> {
  const me = await adminOnly();
  if (typeof me === "string") return { ok: false, message: me };
  const v = (name: keyof typeof COMPANY_KEYS) => String(form.get(name) ?? "").trim();
  const problem =
    RULES.phone(v("phone")) ??
    RULES.email(v("email")) ??
    RULES.address(v("street")) ??
    RULES.postal_code(v("postcode")) ??
    RULES.city(v("city")) ??
    (orgNrOk(v("orgNr")) ? null : "Org.nr: tio siffror, t.ex. 000000-0000.") ??
    (linkOk(v("google")) ? null : "Google-länken ska börja med https://") ??
    // Facebook, Instagram and TikTok may be empty (no account yet), but a link that is there must be a real https address.
    (!v("facebook") || linkOk(v("facebook")) ? null : "Facebook-länken ska börja med https://") ??
    (!v("instagram") || linkOk(v("instagram")) ? null : "Instagram-länken ska börja med https://") ??
    (!v("tiktok") || linkOk(v("tiktok")) ? null : "TikTok-länken ska börja med https://");
  if (problem) return { ok: false, message: problem };
  const db = getDb();
  const save = (name: keyof typeof COMPANY_KEYS) => {
    const value = name === "postcode" ? v(name).replace(/\s/g, "") : v(name);
    return db.insert(settings).values({ key: COMPANY_KEYS[name], value }).onConflictDoUpdate({ target: settings.key, set: { value } });
  };
  try {
    await write(actorOf(me.user), save("phone"), save("email"), save("street"), save("postcode"), save("city"), save("orgNr"), save("google"), save("facebook"), save("instagram"), save("tiktok"));
  } catch (e) {
    return { ok: false, message: `Kunde inte spara: ${dbMessage(e)}` };
  }
  // Every public page shows these facts (the footer is on all of them).
  revalidatePath("/", "layout");
  return { ok: true, message: "Sparat ✓" };
}
