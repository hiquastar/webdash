// @map The made-up demo data as SQL statements: 40 customers around Helsingborg with abonnemang, visits and
// one-off jobs, so every part of the dashboard can be tried. Used by scripts/seed-demo.mjs (local D1) and by the
// nightly reset of the public demo (lib/demoReset.mjs, run from worker.ts). Pure: no files, no database.
// Prices come from quote() in lib/pricing.ts and times from lib/when.ts: the same code the app uses.
// Made up only: example.com e-mails, 070-17406xx (numbers kept for films and tests), test personnummer from 1912.
// streets: optional list of real street names ({ name, postal_code, city }); without it a customer gets only an ort.
import { quote } from "@/lib/pricing";
import { addDays, pickFreeStart, toIso, weekday } from "@/lib/when";
import { lookupOrt, lookupPostcode } from "@/lib/postnummer";
import { RULES, fullName } from "@/lib/customerRules";
import { DAY, todayKey } from "@/lib/jobs";

const assert = {
  ok: (v, m) => { if (!v) throw new Error(m); },
  equal: (a, b, m) => { if (a !== b) throw new Error(m); },
};

// Made-up names, picked for this demo (not from any customer list).
// The same made-up data every run (apart from the dates, which follow today).
let seed = 2026; // reset at the start of demoStatements()
const rnd = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const int = (from, count) => from + Math.floor(rnd() * count); // from, from+1 ... from+count-1
const pick = (list) => list[Math.floor(rnd() * list.length)];

const FIRST = ["Alva", "Bertil", "Cornelia", "David", "Edvin", "Filippa", "Gösta", "Hedda", "Isak", "Juni", "Kasper", "Lova", "Melvin", "Nora", "Otto", "Pia", "Rasmus", "Saga", "Tage", "Ulla", "Valter", "Vera", "Albin", "Bodil", "Folke", "Greta", "Hugo", "Iris", "Jack", "Kerstin", "Leo", "Majken", "Noah", "Olivia", "Pontus", "Ronja", "Sixten", "Tilda", "Vincent", "Ylva"];
const LAST = ["Granlund", "Åkesson", "Wiklander", "Rosvall", "Hellqvist", "Tornberg", "Lövgren", "Sandahl", "Ekvall", "Brodin", "Nordqvist", "Hallberg", "Lindmark", "Rydén", "Ståhl", "Bergkvist", "Molander", "Kjellberg", "Fridén", "Östlund", "Hagström", "Vikström", "Sundin", "Lidén", "Ahlqvist", "Cederlund", "Edlund", "Holmqvist", "Jarl", "Kronberg", "Lagerqvist", "Nyberg", "Palmgren", "Rehn", "Skog", "Thorén", "Unger", "Wahlberg", "Zetterlund", "Örn"];
// Where each customer lives. Most in Helsingborg kommun, some outside (the travel fee).
const PLACES = ["Helsingborg", "Helsingborg", "Helsingborg", "Råå", "Helsingborg", "Ödåkra", "Helsingborg", "Rydebäck", "Helsingborg", "Höganäs", "Helsingborg", "Påarp", "Helsingborg", "Ramlösa", "Ängelholm", "Helsingborg", "Viken", "Helsingborg", "Mörarp", "Landskrona", "Helsingborg", "Råå", "Helsingborg", "Höganäs", "Helsingborg", "Kattarp", "Bjuv", "Helsingborg", "Rydebäck", "Ängelholm", "Helsingborg", "Nyhamnsläge", "Helsingborg", "Ödåkra", "Landskrona", "Helsingborg", "Höganäs", "Helsingborg", "Vejbystrand", "Helsingborg"];
const NOTIS = ["Hund i trädgården.", "Grinden är trög, lyft lite.", "Ring på dörren innan ni börjar.", "Ingång på baksidan.", "Ring 10 minuter innan ni kommer.", "Stegen står i garaget."];
const STAFF = ["Betalar alltid med Swish direkt.", "Vill ha samma tid varje gång.", "Var försiktig med fönsterbänkarna inne, nymålade.", "Fråga om solpanelerna nästa gång.", "Gamla spröjsfönster, ta det lugnt.", "Tipsade grannen om oss."];
const JOB_NOTES = ["Ring 30 minuter innan.", "Stege behövs på baksidan.", "Katten får inte gå ut.", "Nyckel i brevlådan.", "Parkera på gatan, inte på uppfarten.", "Kunden hemma efter 10."];
// Today: who, at what minute of the day, and how far it has come.
const TODAY = { 2: [450, "done"], 6: [570, "done"], 12: [660, "in_progress"], 20: [810, "confirmed"], 30: [930, "confirmed"] };

// The example Prislista, tabs and plans.
// Added only to an empty table, so prices staff changed in Inställningar stay.
// shortcut: the demo jobs are priced from THIS list, so with a changed local Prislista their copies differ; fine for demo.
const SECTIONS = [["Bottenvåning", 0, true], ["Ovanvåning", 1, true], ["Uterum", 2, true], ["Glasräcke", 3, true], ["Solpaneler", 4, false], ["Övrigt", 98, false], ["Resa", 99, false]];
const frames = Object.fromEntries(SECTIONS.map(([name, , f]) => [name, f]));
const ITEMS = [
  [1, "Bottenvåning", "Ordinarie fönster", 70, 50, true, false, 1],
  [2, "Bottenvåning", "Avtagbar spröjs", 100, 80, true, false, 2],
  [3, "Bottenvåning", "Fast spröjs", 120, 100, true, false, 3],
  [4, "Bottenvåning", "Stort fönster (över 2 m)", 140, 110, true, false, 4],
  [5, "Ovanvåning", "Högt fönster", 90, 60, true, false, 1],
  [6, "Ovanvåning", "Högt med spröjs", 120, 90, true, false, 2],
  [7, "Ovanvåning", "Stort gavelfönster", 160, 120, true, false, 3],
  [8, "Uterum", "Panel", 50, 40, true, false, 1],
  [9, "Glasräcke", "Glas", 40, null, true, false, 1],
  [10, "Solpaneler", "Solpanel", 500, null, false, false, 1],
  [11, "Resa", "Resetillägg utanför Helsingborg", 150, null, false, false, 1],
  [12, "Övrigt", "Extra arbete", 0, null, true, false, 0],
  [13, "Övrigt", "Material", 0, null, false, false, 1],
  [14, "Övrigt", "Rabatt", 0, null, false, true, 2],
].map(([id, section, name, price_out, price_in, rut, discount, sort]) => ({ id, section, name, price_out, price_in, rut, rut_percent: 50, discount, sort, frames: frames[section] }));
const PLANS = [["Guld", 6, ["Utsida", "Invändig puts", "Karmar"]], ["Silver", 8, ["Utsida", "Invändig puts"]], ["Brons", 12, ["Utsida"]]];

// ---- helpers ----

// A value as SQL. { raw } is written as it is (a sub-select), any other object as JSON text.
const sqlValue = (v) =>
  v === null || v === undefined ? "NULL"
  : typeof v === "number" ? String(v)
  : typeof v === "boolean" ? (v ? "1" : "0")
  : typeof v === "object" && "raw" in v ? v.raw
  : `'${(typeof v === "string" ? v : JSON.stringify(v)).replaceAll("'", "''")}'`;
const insert = (table, row) => `INSERT INTO ${table} (${Object.keys(row).join(", ")}) VALUES (${Object.values(row).map(sqlValue).join(", ")});`;
const SERVICE = { raw: "(SELECT id FROM services WHERE name = 'Fönsterputs')" };

// A test personnummer from 1912 with a correct check digit (Luhn), as the app's form checks it.
function personnummer(i) {
  const body = `12${String(10 + Math.floor((i - 1) / 28)).padStart(2, "0")}${String(1 + ((i - 1) % 28)).padStart(2, "0")}9${String(i).padStart(2, "0")}`;
  let total = 0;
  for (let k = 0; k < 9; k++) {
    const n = Number(body[k]) * (k % 2 === 0 ? 2 : 1);
    total += Math.floor(n / 10) + (n % 10);
  }
  return `19${body}${(10 - (total % 10)) % 10}`;
}
// Saturday and Sunday move to the Monday after.
const weekdayOnly = (day) => (weekday(day) === 6 ? addDays(day, 2) : weekday(day) === 0 ? addDays(day, 1) : day);

// What one house has: 1 to 4 kinds of window with a count that fits the kind. The same house every visit.
const WINDOW_ITEMS = ITEMS.filter((i) => i.section !== "Resa" && i.section !== "Övrigt");
function house() {
  const kinds = [...WINDOW_ITEMS].sort(() => rnd() - 0.5).slice(0, int(1, 4));
  return Object.fromEntries(kinds.map((k) => [k.id, k.section.startsWith("Sol") ? int(8, 17) : k.section.startsWith("Glas") ? int(3, 8) : int(2, 11)]));
}
// Övrigt for one job, now and then: extra work or material, or a rabatt.
function extras() {
  const out = {};
  if (rnd() < 0.18) out[pick([12, 13])] = int(3, 6) * 50;
  if (rnd() < 0.08) out[14] = int(2, 3) * 50;
  return out;
}
const ALL_TABS = [...new Set(ITEMS.map((i) => i.section))];

// Starts already taken (milliseconds), so no two jobs are within 30 minutes, like the app's rule.
const GAP = 30 * 60_000;
let taken = [];
function slot(day, minute) {
  const ms = pickFreeStart(Date.parse(toIso(day, Math.floor(minute / 60), minute % 60)), taken, GAP);
  return ms === null ? null : new Date(ms).toISOString();
}

// A real street in that ort (its postcode belongs to that ort), else anywhere in Helsingborg kommun.
function addressIn(withCode, ort) {
  const here = withCode.filter((s) => s.city === ort && lookupPostcode(s.postal_code)?.ort === ort);
  const list = here.length ? here : withCode.filter((s) => lookupPostcode(s.postal_code)?.kommun === "Helsingborg");
  return list.length ? pick(list) : null;
}

export function demoStatements(streets = []) {
  seed = 2026;
  taken = [];
  const withCode = streets.filter((s) => s.postal_code);

  const today = todayKey();
  const now = Date.now();
  const out = [
      // Demo data is no change anyone made: quiet keeps it out of the Ändringslogg (lib/db/schema.ts, auditContext).
    "DELETE FROM audit_context;",
    "INSERT INTO audit_context (quiet) VALUES (1);",
    // Jobs and abonnemang first: a customer who still has them cannot be deleted (drizzle/0004_keep_customers.sql).
    "DELETE FROM bookings WHERE customer_id IN (SELECT id FROM customers WHERE email LIKE '%@example.com');",
    "DELETE FROM subscriptions WHERE customer_id IN (SELECT id FROM customers WHERE email LIKE '%@example.com');",
    "DELETE FROM customers WHERE email LIKE '%@example.com';",
    "INSERT INTO services (name, price_sek, active) SELECT 'Fönsterputs', 0, 1 WHERE NOT EXISTS (SELECT 1 FROM services WHERE name = 'Fönsterputs');",
    ...SECTIONS.map(([name, sort, f]) => `INSERT OR IGNORE INTO price_sections (name, sort, frames) VALUES (${sqlValue(name)}, ${sort}, ${f ? 1 : 0});`),
    `INSERT INTO price_items (id, section, name, price_out, price_in, rut, rut_percent, discount, sort) SELECT * FROM (VALUES ${ITEMS.map((i) =>
      `(${[i.id, i.section, i.name, i.price_out, i.price_in, i.rut, i.rut_percent, i.discount, i.sort].map(sqlValue).join(", ")})`).join(", ")}) WHERE NOT EXISTS (SELECT 1 FROM price_items);`,
    ...PLANS.map(([name, weeks, includes], sort) => `INSERT OR IGNORE INTO plans (name, interval_weeks, includes, sort) VALUES (${sqlValue(name)}, ${weeks}, ${sqlValue(includes)}, ${sort});`),
  ];
  let jobs = 0;

  for (let i = 1; i <= 40; i++) {
    const [first, last] = [FIRST[i - 1], LAST[i - 1]];
    const street = addressIn(withCode, PLACES[i - 1]);
    const kommun = street ? lookupPostcode(street.postal_code)?.kommun : lookupOrt(PLACES[i - 1])?.kommun;
    const travel = (kommun ?? "Helsingborg") !== "Helsingborg";
    const pnr = personnummer(i);
    assert.equal(RULES.personnummer(pnr), null, `personnummer ${pnr} must pass the app's own rule`);
    const id = crypto.randomUUID();
    const email = `${(first + (i % 3 === 0 ? "" : ".") + last).toLowerCase().replace(/[åä]/g, "a").replace(/ö/g, "o").replace(/é/g, "e")}${i % 5 === 0 ? i * 7 : ""}@example.com`;
    const customer = {
      id, first_name: first, last_name: last, name: fullName(first, last), email,
      phone: `070-17406${String(4 + i).padStart(2, "0")}`, personnummer: pnr,
      address: street ? `${street.name} ${int(1, 60)}${rnd() < 0.15 ? "B" : ""}` : null,
      postal_code: street?.postal_code ?? null, city: street?.city ?? PLACES[i - 1],
      portkod: rnd() < 0.3 ? String(int(0, 10000)).padStart(4, "0") : null,
      notis: rnd() < 0.35 ? pick(NOTIS) : null,
      staff_note: rnd() < 0.3 ? pick(STAFF) : null,
    };
    const rows = [];
    const add = (row) => {
      rows.push(row);
      if (row.status !== "cancelled") taken.push(Date.parse(row.starts_at));
    };

    const windows = house();
    const frameless = rnd() < 0.15;
    const useRut = rnd() > 0.08; // a few have used up their RUT this year
    let want = 7 * 60 + 30 * int(0, 19); // a usual time between 07:00 and 16:00
    const priced = (inside, amounts = {}) => quote(ITEMS, { qty: windows, amounts, inside, frameless, rut: useRut, travel });
    let subscription = null;

    if (i % 2 === 1) {
      // The abonnemang: a plan, sometimes with its own interval or an extra in Ingår.
      const [plan, planWeeks, planIncludes] = pick(PLANS);
      const weeks = [13, 25].includes(i) ? Math.max(planWeeks - 2, 2) : i === 31 ? planWeeks + 2 : planWeeks;
      const includes = [...planIncludes, ...([7, 19].includes(i) ? ["Inglasad balkong"] : [])];
      const season = [5, 11, 17, 29, 37].includes(i) ? "Säsong" : "Helår";
      const status = [15, 27, 33].includes(i) ? "paused" : [9, 21, 39].includes(i) ? "cancelled" : "active";
      const stopOn = status === "paused" ? addDays(today, -int(5, 40)) : status === "cancelled" ? addDays(today, -int(10, 90)) : null;
      const inside = includes.includes("Invändig puts") ? ALL_TABS : [];
      const q = priced(inside);
      let d = weekdayOnly(addDays(today, -int(90, 570))); // started 3 to 22 months ago
      subscription = {
        id: crypto.randomUUID(), customer_id: id, plan, interval_weeks: weeks, price_sek: q.toPay, includes, season, status,
        started_on: d, paused_on: status === "paused" ? stopOn : null, cancelled_on: status === "cancelled" ? stopOn : null, windows: q.windows,
      };

      // Every visit from the start: before today mostly Klar, now and then avbokad; an active abonnemang has 4 coming.
      // Säsong only april to oktober. A visit with Övrigt gets its own price (not the agreed one).
      // Two are late (Försenade on Kunder): their visits stopped more than an interval ago and none is booked.
      const late = [25, 35].includes(i);
      for (let coming = 0; coming < 4; d = addDays(d, 7 * weeks)) {
        if (late && d >= addDays(today, -7 * weeks - 14)) break;
        if (d >= today && status !== "active") break;
        if (stopOn && d > stopOn) break;
        const month = Number(d.slice(5, 7));
        if (season === "Säsong" && (month < 4 || month > 10)) {
          d = addDays(d, 7 - 7 * weeks); // one week on (the loop adds the interval back)
          continue;
        }
        const vStatus = d >= today ? "confirmed"
          : [3, 23].includes(i) && addDays(d, 7 * weeks) >= today ? "confirmed" // never marked: shows in Att åtgärda
          : rnd() < 0.04 ? "cancelled" : "done";
        const t = slot(d, want);
        if (!t) continue;
        if (d < today && rnd() < 0.12) {
          const extra = priced(inside, extras());
          add({ id: crypto.randomUUID(), customer_id: id, service_id: SERVICE, starts_at: t, price_sek: extra.toPay, status: vStatus, windows: extra.windows, subscription_id: subscription.id, notes: rnd() < 0.5 ? "Tvättade även garageporten." : null });
        } else {
          add({ id: crypto.randomUUID(), customer_id: id, service_id: SERVICE, starts_at: t, price_sek: subscription.price_sek, status: vStatus, windows: { ...subscription.windows, agreed: true }, subscription_id: subscription.id, notes: null });
        }
        if (d >= today) coming++;
      }
    } else {
      // One-off customers: 1 to 4 jobs in the last 18 months, mostly spring to early autumn.
      for (let k = int(1, 4); k > 0; k--) {
        let d = addDays(today, -int(7, 540));
        if ([11, 12, 1, 2].includes(Number(d.slice(5, 7))) && rnd() < 0.6) {
          d = `${d.slice(0, 4)}-${String(int(4, 6)).padStart(2, "0")}-${String(int(1, 28)).padStart(2, "0")}`;
          if (d >= today) d = addDays(d, -365);
        }
        const t = slot(weekdayOnly(d), want);
        if (!t) continue;
        const q = priced(rnd() < 0.4 ? ALL_TABS : [], extras());
        add({ id: crypto.randomUUID(), customer_id: id, service_id: SERVICE, starts_at: t, price_sek: q.toPay, status: rnd() < 0.06 ? "cancelled" : "done", windows: q.windows, notes: rnd() < 0.2 ? pick(JOB_NOTES) : null });
      }
      // Today, late (passed but still Bokad: Att åtgärda), and coming jobs (some avbokade).
      let d = null;
      let vStatus = "confirmed";
      if (TODAY[i]) [d, want, vStatus] = [today, ...TODAY[i]];
      else if ([8, 18].includes(i)) {
        d = weekdayOnly(addDays(today, i === 8 ? -3 : -6));
        if (d >= today) d = addDays(d, -7);
      } else if ([4, 10, 14, 16, 22, 26, 28, 34, 36, 40].includes(i)) {
        d = weekdayOnly(addDays(today, int(1, 21)));
        if ([26, 40].includes(i)) vStatus = "cancelled";
      }
      const t = d && slot(d, want);
      if (t) {
        const q = priced([], extras());
        add({ id: crypto.randomUUID(), customer_id: id, service_id: SERVICE, starts_at: t, price_sek: q.toPay, status: vStatus, windows: q.windows, notes: vStatus === "cancelled" ? "Kunden ringde och avbokade." : rnd() < 0.4 ? pick(JOB_NOTES) : null });
      }
    }

    // The customer was added a little before their first job (or a few weeks ago if they have none).
    const firstMs = rows.length ? Math.min(...rows.map((r) => Date.parse(r.starts_at))) : now - 20 * DAY;
    customer.created_at = new Date(firstMs - int(1, 20) * DAY).toISOString();
    out.push(insert("customers", customer));
    if (subscription) out.push(insert("subscriptions", subscription));
    for (const r of rows.sort((a, b) => a.starts_at.localeCompare(b.starts_at))) out.push(insert("bookings", r));
    jobs += rows.length;
  }
  out.push("DELETE FROM audit_context;");
  assert.ok(jobs > 150, `only ${jobs} jobs: something in the loops is off`);
  return { statements: out, jobs };
}
