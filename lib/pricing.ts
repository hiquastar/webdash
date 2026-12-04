// @map Window prices: the price list rows, what was picked, and the price after "utan fönsterram", Övrigt,
// the travel fee and RUT. Pure functions: the browser uses them for the live total, the server again for the
// price that is saved. Used by components/dashboard/booking/WindowPicker.tsx, app/dashboard/actions.ts and the
// abonnemang form. Tests: tests/pricing.test.mjs. The tables: price_items and price_sections (lib/db/schema.ts).

import type { Zone } from "@/lib/travel";
import { FASCIA, GROUND, GUTTER, SOLAR, UPPER } from "@/lib/windows";

// A tab of the Prislista (a part of the house: Bottenvåning, Ovanvåning ...). Staff name them in Inställningar,
// so a tab is any name. Two tabs are fixed, the app needs them by their name:
// "Resa" holds the travel fee zones (one is chosen, not counted: lib/travel.ts), "Övrigt" holds amounts typed for each job
// (extra work, material, a rabatt ...). They can never be renamed or removed.
export type Section = string;
export const TRAVEL: Section = "Resa";
export const OTHER: Section = "Övrigt";
export const FIXED_TABS: readonly Section[] = [TRAVEL, OTHER];

// Kronor the Swedish way, without öre: "1 200 kr". One formatter for every page and card.
export const kr = new Intl.NumberFormat("sv-SE", { style: "currency", currency: "SEK", maximumFractionDigits: 0 });

// One row of the price list. price_in is the extra for inside too (null: this kind is only cleaned outside).
// rut: can this kind get RUT-avdrag (solar panels start without, until checked with Skatteverket; travel never).
// rut_percent: how much RUT this kind gets, 50 or 30 % (it depends on the work, the owner sets it per row).
// Missing (an old row): 50.
// frames: its tab gets "utan fönsterram" (−20 %). Missing (an old row): every tab
// except solar panels, the travel fee and Övrigt, as before.
// discount: an Övrigt row that is a rabatt (taken off the labour before RUT) instead of an amount added.
export type PriceItem = {
  id: number;
  section: Section;
  name: string;
  price_out: number;
  price_in: number | null;
  rut: boolean;
  rut_percent?: number;
  frames?: boolean;
  discount?: boolean;
};
const hasFrames = (i: PriceItem) => i.frames ?? (i.section !== "Solpaneler" && !FIXED_TABS.includes(i.section));

// The tabs with windows (parts of the house) in the order the rows come in, without Resa and Övrigt.
// Works for price list rows and for the lines saved on a job: both carry their tab in "section".
export const tabsOf = (rows: { section: Section }[]) => [...new Set(rows.map((r) => r.section))].filter((s) => !FIXED_TABS.includes(s));

// One tab, as Inställningar edits it. key: the saved name, or "new:1" for a tab made now.
type PriceTab = { key: string; name: string; frames: boolean; remove: boolean; sort: number };

// What staff picked: how many of each kind (by price list id), the parts cleaned inside too, "utan fönsterram",
// whether the customer gets RUT-avdrag at all, the travel fee (the id of the chosen Resa row, null for none), and
// the Övrigt amounts in whole kronor (by price list id).
export type Picked = {
  qty: Record<number, number>;
  amounts: Record<number, number>;
  inside: Section[];
  frameless: boolean;
  rut: boolean;
  travel: number | null;
};
export const NOTHING: Picked = { qty: {}, amounts: {}, inside: [], frameless: false, rut: true, travel: null };

// The Resa rows (Zon 1, Zon 2, Zon 3) in the Prislista's order, and the row for a zone (lib/travel.ts):
// zone n is the n-th row. Zone 0 (Helsingborg), no zone, or a zone without a row: no fee.
export const travelRows = (items: PriceItem[]) => items.filter((i) => i.section === TRAVEL);
export const feeFor = (items: PriceItem[], zone: Zone | null) => (zone ? (travelRows(items)[zone - 1]?.id ?? null) : null);

// What is saved on a booking or abonnemang (the jsonb column "windows"): a copy of names and prices,
// so a later price change never changes an old job. unit = one window, inside included when picked;
// for an Övrigt line the amount (qty 1).
// rutPercent: the RUT share of this kind (with rut true). Missing on lines saved before it was per row: 50.
// discount: an Övrigt rabatt, taken off instead of added.
export type Line = {
  item: number;
  section: Section;
  name: string;
  qty: number;
  inside: boolean;
  unit: number;
  rut: boolean;
  rutPercent?: number;
  discount?: boolean;
};
// agreed: a booking that took the abonnemang's agreed price per visit (its windows were exactly the abonnemang's).
export type Windows = {
  frameless: boolean;
  rut: boolean;
  rutSek: number;
  lines: Line[];
  agreed?: boolean;
};

export const FRAMELESS_OFF = 0.2; // utan fönsterram: 20 % off the windows
// Tax deductions a row can have (Inställningar, per row): RUT 50 % (household work like window cleaning) or
// ROT 30 % (work on the house like gutters, Skatteverket 2026). Stored as the share; 30 means ROT.
// 40 % was dropped. The database check still allows it (price_items_rut_percent in
// lib/db/schema.ts); no row uses it, and the form no longer offers or accepts it.
export const RUT_PERCENTS = [50, 30] as const;
export const percentOf = (n: number | undefined) => RUT_PERCENTS.find((p) => p === n) ?? 50;
// The deduction's name for a share, as Skatteverket calls it. Only the customer's Beställ shows names; the
// dashboard shows the share alone, so a new rate is one number to change.
export const deductionOf = (n: number | undefined) => (percentOf(n) === 30 ? "ROT" : "RUT");
// One window's price after RUT, rounded as quote() does (the RUT down), so /priser shows what is charged.
export const afterRut = (sek: number, percent: number) => sek - Math.floor((sek * percent) / 100);
// What the inside adds after RUT: quote() rounds once over both sides, so it is the difference, not its own rounding.
export const insideAfterRut = (out: number, inside: number, percent: number) => afterRut(out + inside, percent) - afterRut(out, percent);
// The RUT shares used by some lines, for the RUT line's label ("RUT-avdrag 50 %", or several).
export const rutPercentsOf = (lines: Line[]) => [...new Set(lines.filter((l) => l.rut).map((l) => percentOf(l.rutPercent)))];

// The price of what was picked. Only kinds in the price list count, so an old or made-up id adds nothing.
// noRut: the part with no RUT (solar panels, material, travel). hasWindows: windows were counted, not only
// travel or Övrigt.
export function quote(items: PriceItem[], picked: Picked) {
  const framedTabs = new Set(items.filter(hasFrames).map((i) => i.section));
  const line = (i: PriceItem, qty: number, unit?: number): Line => {
    const inside = unit === undefined && i.price_in !== null && picked.inside.includes(i.section);
    const rut = i.rut && !i.discount && i.section !== TRAVEL;
    return {
      item: i.id,
      section: i.section,
      name: i.name,
      qty,
      inside,
      unit: unit ?? i.price_out + (inside ? (i.price_in ?? 0) : 0),
      rut,
      ...(rut ? { rutPercent: percentOf(i.rut_percent) } : {}),
      ...(i.discount ? { discount: true } : {}),
    };
  };
  const counted = items.filter((i) => !FIXED_TABS.includes(i.section) && (picked.qty[i.id] ?? 0) > 0).map((i) => line(i, picked.qty[i.id]));
  // Övrigt: the typed amounts. An amount added (extra work, material) or a rabatt.
  const typed = items.filter((i) => i.section === OTHER && (picked.amounts[i.id] ?? 0) > 0).map((i) => line(i, 1, picked.amounts[i.id]));
  const added = typed.filter((l) => !l.discount);
  const cuts = typed.filter((l) => l.discount);
  const fee = travelRows(items).find((i) => i.id === picked.travel);
  // What costs money: the windows, Övrigt added, the travel fee.
  const priced = [...counted, ...added, ...(fee ? [line(fee, 1)] : [])];

  // Price and discount, counted apart for each RUT share (50 %, 30 %) and the part without RUT,
  // so RUT is only taken where it belongs, and at that kind's share.
  const sum = (mine: Line[]) => {
    const gross = mine.reduce((s, l) => s + l.unit * l.qty, 0);
    const framed = mine.filter((l) => framedTabs.has(l.section)).reduce((s, l) => s + l.unit * l.qty, 0);
    return { gross, discount: picked.frameless ? Math.round(framed * FRAMELESS_OFF) : 0 };
  };
  const noRut = sum(priced.filter((l) => !l.rut));
  const parts = RUT_PERCENTS.map((percent) => {
    const s = sum(priced.filter((l) => l.rut && percentOf(l.rutPercent) === percent));
    return { percent, ...s, labour: s.gross - s.discount };
  });
  const labour = parts.reduce((s, p) => s + p.labour, 0);
  // A rabatt is on the labour, so it can never be more than the labour. It is shared over the RUT parts
  // by their size, and RUT is taken from what is left.
  const rabatt = Math.min(
    cuts.reduce((s, l) => s + l.unit, 0),
    labour,
  );
  // Only when the customer gets RUT. Rounded down once, for the whole sum: the RUT may never be more than the
  // share, and rounding each share (50 %, 30 %) on its own lost up to 1 kr (55.5 + 31.5 gave 86, not 87).
  // Whole numbers until that one division: decimals first gave 19.9999 -> 19.
  const rut =
    picked.rut && labour ? Math.floor((parts.reduce((s, p) => s + p.labour * p.percent, 0) * (labour - rabatt)) / (100 * labour)) : 0;
  const gross = parts.reduce((s, p) => s + p.gross, 0) + noRut.gross;
  const discount = parts.reduce((s, p) => s + p.discount, 0) + noRut.discount;
  // Saved in this order: windows, Övrigt (added, then rabatt), the travel fee.
  const lines = [...counted, ...added, ...cuts, ...priced.filter((l) => l.section === TRAVEL)];
  const windows: Windows | null = lines.length ? { frameless: picked.frameless, rut: picked.rut, rutSek: rut, lines } : null;
  return {
    lines,
    gross,
    discount,
    rabatt,
    rut,
    noRut: noRut.gross,
    travel: fee?.price_out ?? 0,
    hasWindows: counted.length > 0,
    toPay: gross - discount - rabatt - rut,
    windows,
  };
}

// How long a visit takes: 5 minutes for each window or panel (the owner's rule), Resa and Övrigt not counted.
export const MIN_PER_WINDOW = 5;

// The Rabatt as typed (the Övrigt rows marked rabatt). quote() takes off at most the labour with RUT (its rabatt),
// so a bigger typed rabatt is refused on the server and shown as a warning in the form.
export const typedRabatt = (lines: Line[]) => lines.filter((l) => l.discount).reduce((sum, l) => sum + l.unit, 0);
export const windowCount = (lines: Line[]) => lines.filter((l) => !FIXED_TABS.includes(l.section)).reduce((sum, l) => sum + l.qty, 0);
// The lines that are windows, for the words "4 fönster" (Beställ, the staff e-mail): solar panels, gutters and barge
// boards are counted for the visit's time (windowCount) but are not windows.
export const windowsOnly = (lines: Line[]) => lines.filter((l) => ![SOLAR, GUTTER, FASCIA].includes(l.section));

// The same windows, inside parts and choices? Used to see that a booking is exactly the abonnemang's visit.
export function samePicked(a: Picked, b: Picked) {
  const sorted = (r: Record<number, number>) => Object.entries(r).sort(([x], [y]) => Number(x) - Number(y));
  const key = (p: Picked) => JSON.stringify([sorted(p.qty), sorted(p.amounts), [...p.inside].sort(), p.frameless, p.rut, p.travel]);
  return key(a) === key(b);
}

// Reads the picker's hidden fields from a sent form: win_<id> = how many, amount_<id> = an Övrigt amount
// in kronor (empty = 0), inside = a part, "1" for frameless and rut, and travel = the chosen Resa row's id (or empty).
// Returns a message instead when a number is wrong. The server calls this.
export function readPicked(form: FormData): Picked | string {
  const qty: Record<number, number> = {};
  const amounts: Record<number, number> = {};
  for (const [key, value] of form.entries()) {
    const win = /^win_(\d+)$/.exec(key)?.[1];
    const amount = /^amount_(\d+)$/.exec(key)?.[1];
    const raw = String(value).replace(/\s/g, "");
    if (win) {
      if (!/^\d{1,3}$/.test(raw)) return "Antal fönster ska vara 0 till 999.";
      if (Number(raw) > 0) qty[Number(win)] = Number(raw);
    } else if (amount && raw) {
      if (!(/^\d{1,6}$/.test(raw) && Number(raw) <= 100_000)) return "Övrigt ska vara hela kronor, högst 100 000.";
      if (Number(raw) > 0) amounts[Number(amount)] = Number(raw);
    }
  }
  // A tab's name (any name staff gave it); the travel fee is never cleaned inside.
  const inside = form.getAll("inside").map(String).filter((t) => t && t.length <= 40 && !FIXED_TABS.includes(t));
  const on = (key: string) => form.get(key) === "1";
  const travel = String(form.get("travel") ?? "");
  if (travel && !/^\d+$/.test(travel)) return "Välj en resezon.";
  return { qty, amounts, inside, frameless: on("frameless"), rut: on("rut"), travel: travel ? Number(travel) : null };
}

// One row of the Prislista form, ready to save. id null: a new row. active false: hidden from the pickers.
type PriceRow = Omit<PriceItem, "id"> & { id: number | null; active: boolean; sort: number };

// Reads the tabs of the Prislista form: every tab sends tab_key (its saved name, or "new:1"), tab_name,
// tab_frames and tab_remove ("1" or "0"), matched by position. Returns a message instead when something is wrong.
export function parsePriceTabs(form: FormData): PriceTab[] | string {
  const col = (key: string) => form.getAll(key).map((v) => String(v).trim());
  const cols = ["tab_key", "tab_name", "tab_frames", "tab_remove"].map(col);
  const [keys, names, frames, removes] = cols;
  if (new Set(cols.map((c) => c.length)).size !== 1) return "Formuläret är trasigt. Ladda om sidan.";
  const tabs: PriceTab[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < keys.length; i++) {
    const [key, name] = [keys[i], names[i].replace(/\s+/g, " ")];
    const remove = removes[i] === "1";
    const fixed = FIXED_TABS.includes(key);
    if (key.startsWith("new:") && remove) continue; // a new tab taken away again before saving
    if (!name || name.length > 40) return "Varje flik behöver ett namn (högst 40 tecken).";
    // Resa and Övrigt are needed by their names: they keep them and stay.
    if (fixed && (name !== key || remove)) return `Fliken ${key} kan inte ändras eller tas bort.`;
    const taken = FIXED_TABS.find((t) => t.toLowerCase() === name.toLowerCase());
    if (!fixed && taken) return `Namnet ${taken} används redan av appen.`;
    if (seen.has(name.toLowerCase())) return `Två flikar heter ${name}.`;
    seen.add(name.toLowerCase());
    // Övrigt and Resa always last, in that order.
    const sort = key === TRAVEL ? 99 : key === OTHER ? 98 : i;
    tabs.push({ key, name, frames: frames[i] === "1" && !fixed, remove, sort });
  }
  return tabs;
}

// Reads the Prislista form. Every row sends id (empty when new), section (its tab's key), name, price_out,
// price_in, rut, active and discount, matched by position. New rows left empty are skipped.
// tabNames: each tab's key and the name it is saved with (from parsePriceTabs), so a row follows a renamed tab.
// Returns a message instead when something is wrong.
export function parsePriceRows(form: FormData, tabNames: Map<string, string>): PriceRow[] | string {
  const col = (key: string) => form.getAll(key).map((v) => String(v).trim());
  const cols = ["id", "section", "name", "price_out", "price_in", "rut", "active", "discount"].map(col);
  const [ids, sections, names, outs, ins, ruts, actives, discounts] = cols;
  const broken = "Formuläret är trasigt. Ladda om sidan.";
  if (new Set(cols.map((c) => c.length)).size !== 1) return broken;
  // Whole kronor, at most 100 000 (the same limit as the database).
  const kronor = (v: string) => (/^\d{1,6}$/.test(v) && Number(v) <= 100_000 ? Number(v) : null);
  const rows: PriceRow[] = [];
  for (let i = 0; i < ids.length; i++) {
    const [id, name] = [ids[i], names[i]];
    const section = tabNames.get(sections[i]);
    // A new row left empty (an Övrigt row has no price to type, so only its name counts).
    if (!id && !name && (section === OTHER || (!outs[i] && !ins[i]))) continue;
    if (!section || (id && !/^\d+$/.test(id))) return broken;
    if (!name || name.length > 80) return "Varje rad behöver ett namn (högst 80 tecken).";
    // Övrigt has no fixed price: the amount is typed for each job.
    const other = section === OTHER;
    // An empty price ("–" in the form) is 0, like a price typed as 0.
    const priceOut = other || outs[i] === "" ? 0 : kronor(outs[i]);
    const priceIn = other || ins[i] === "" || section === TRAVEL ? null : kronor(ins[i]);
    if (priceOut === null || (!other && ins[i] !== "" && section !== TRAVEL && priceIn === null)) return `Skriv priset för ${name} i hela kronor.`;
    // RUT: "0" (none), "30" or "50" ("1" from an older form: 50). The travel fee never gets RUT
    // (Skatteverket: travel costs give no deduction), and neither does a rabatt.
    if (!["0", "1", ...RUT_PERCENTS.map(String)].includes(ruts[i])) return broken;
    const discount = other && discounts[i] === "1";
    const rut = ruts[i] !== "0" && section !== TRAVEL && !discount;
    const rutPercent = percentOf(Number(ruts[i]));
    // 0 is "–": an inside price of 0 means "not cleaned inside" (no Invändigt choice).
    rows.push({
      id: id ? Number(id) : null,
      section,
      name,
      price_out: priceOut,
      price_in: priceIn === 0 ? null : priceIn,
      rut,
      rut_percent: rutPercent,
      discount,
      // A Resa zone is always shown: zone n is the n-th row, so a hidden one would move every zone up a price.
      active: section === TRAVEL || actives[i] !== "0",
      sort: i,
    });
  }
  return rows;
}

// A saved copy back into a pick, to fill the picker (Boka besök for an abonnemang, Ändra plan).
export function pickedOf(windows: Windows | null | undefined): Picked {
  if (!windows) return NOTHING;
  const counted = windows.lines.filter((l) => !FIXED_TABS.includes(l.section));
  return {
    qty: Object.fromEntries(counted.map((l) => [l.item, l.qty])),
    amounts: Object.fromEntries(windows.lines.filter((l) => l.section === OTHER).map((l) => [l.item, l.unit])),
    inside: [...new Set(counted.filter((l) => l.inside).map((l) => l.section))],
    frameless: windows.frameless,
    rut: windows.rut ?? true,
    travel: windows.lines.find((l) => l.section === TRAVEL)?.item ?? null,
  };
}

// The example house of the home page and /priser: 10 windows downstairs and 6 upstairs, outside only, after RUT,
// from the first row of the Bottenvåning and Ovanvåning tabs, by quote() (the same maths as /bestall and the
// dashboard). null when either tab is missing or the Prislista unreadable: no number at all, rather than a made-up price.
export const EXAMPLE = { down: 10, up: 6 };
export function examplePrice(items: PriceItem[] | null) {
  const down = items?.find((i) => i.section === GROUND);
  const up = items?.find((i) => i.section === UPPER);
  return down && up ? quote([down, up], { ...NOTHING, qty: { [down.id]: EXAMPLE.down, [up.id]: EXAMPLE.up } }).toPay : null;
}
