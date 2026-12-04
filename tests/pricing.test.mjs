// @map Tests for the window prices (lib/pricing.ts): totals, utan fönsterram, RUT on/off, solar panels,
// the travel fee and reading the form. Run: npm test.

import { test } from "node:test";
import assert from "node:assert/strict";
import { NOTHING, afterRut, feeFor, windowCount, windowsOnly, insideAfterRut, parsePriceRows, parsePriceTabs, pickedOf, quote, readPicked, rutPercentsOf, samePicked, tabsOf, typedRabatt } from "../lib/pricing.ts";

// A part of the example price list (the one in scripts/seed-demo.mjs).
const items = [
  { id: 1, section: "Bottenvåning", name: "Ordinarie fönster", price_out: 70, price_in: 50, rut: true },
  { id: 2, section: "Bottenvåning", name: "Avtagbar spröjs", price_out: 100, price_in: 80, rut: true },
  { id: 5, section: "Ovanvåning", name: "Högt fönster", price_out: 90, price_in: 60, rut: true },
  { id: 8, section: "Uterum", name: "Panel", price_out: 111, price_in: null, rut: true },
  { id: 9, section: "Glasräcke", name: "Glas", price_out: 40, price_in: null, rut: true },
  { id: 10, section: "Solpaneler", name: "Solpanel", price_out: 500, price_in: null, rut: false },
  // Resa: three zones in list order (lib/travel.ts). Zon 3 is the old single row (id 11), kept so old jobs read back.
  { id: 12, section: "Resa", name: "Zon 1", price_out: 50, price_in: null, rut: false },
  { id: 13, section: "Resa", name: "Zon 2", price_out: 100, price_in: null, rut: false },
  { id: 11, section: "Resa", name: "Zon 3", price_out: 150, price_in: null, rut: false },
  // Övrigt: amounts typed per job, each row with its own RUT.
  { id: 30, section: "Övrigt", name: "Extra arbete", price_out: 0, price_in: null, rut: true, rut_percent: 50 },
  { id: 31, section: "Övrigt", name: "Material", price_out: 0, price_in: null, rut: false },
  { id: 32, section: "Övrigt", name: "Rabatt", price_out: 0, price_in: null, rut: false, discount: true },
  { id: 33, section: "Övrigt", name: "Trädgårdsarbete", price_out: 0, price_in: null, rut: true, rut_percent: 30 },
];
const pick = (more) => ({ ...NOTHING, ...more });

test("the example from the mock: 8 + 2 inside downstairs, 4 upstairs outside", () => {
  const q = quote(items, pick({ qty: { 1: 8, 2: 2, 5: 4 }, inside: ["Bottenvåning"] }));
  // (70+50)*8 + (100+80)*2 + 90*4 = 960 + 360 + 360
  assert.equal(q.gross, 1680);
  assert.equal(q.rut, 840);
  assert.equal(q.toPay, 840);
  assert.equal(q.windows.rutSek, 840);
  assert.equal(q.windows.lines.find((l) => l.item === 5).inside, false);
});

test("RUT switched off: the customer pays the whole price", () => {
  const q = quote(items, pick({ qty: { 1: 8 }, rut: false }));
  assert.equal(q.rut, 0);
  assert.equal(q.toPay, 560);
  assert.equal(q.windows.rut, false);
});

test("utan fönsterram takes 20 % off before RUT, and RUT is rounded down", () => {
  const q = quote(items, pick({ qty: { 1: 1 }, frameless: true })); // 70
  assert.equal(q.discount, 14);
  assert.equal(q.rut, 28); // half of 56
  assert.equal(q.toPay, 28);
  const odd = quote(items, pick({ qty: { 8: 1 } })); // 111
  assert.equal(odd.rut, 55); // never more than half
  assert.equal(odd.toPay, 56);
});

test("solar panels: no RUT and no utan fönsterram discount, windows next to them keep both", () => {
  const solar = quote(items, pick({ qty: { 10: 2 }, frameless: true }));
  assert.equal(solar.gross, 1000);
  assert.equal(solar.discount, 0);
  assert.equal(solar.rut, 0);
  assert.equal(solar.noRut, 1000);
  assert.equal(solar.toPay, 1000);
  // 8 ordinarie outside (560, minus 20 % = 448, RUT 224) plus 2 panels (1000)
  const both = quote(items, pick({ qty: { 1: 8, 10: 2 }, frameless: true }));
  assert.equal(both.discount, 112);
  assert.equal(both.rut, 224);
  assert.equal(both.toPay, 1224);
});

test("travel fee: added once, never RUT, and only travel is not 'windows'", () => {
  const q = quote(items, pick({ qty: { 1: 2 }, travel: 11 })); // 140 + 150 (Zon 3)
  assert.equal(q.gross, 290);
  assert.equal(q.rut, 70);
  assert.equal(q.toPay, 220);
  assert.equal(q.travel, 150);
  const only = quote(items, pick({ travel: 11 }));
  assert.equal(only.hasWindows, false);
  assert.equal(only.toPay, 150);
  // A count sent for the travel row is ignored: it is a checkbox, not a number of windows.
  assert.equal(quote(items, pick({ qty: { 11: 5 } })).gross, 0);
  // Zon 2 adds its own price; an id that is not a Resa row adds nothing.
  assert.equal(quote(items, pick({ qty: { 1: 2 }, travel: 13 })).travel, 100);
  assert.equal(quote(items, pick({ qty: { 1: 2 }, travel: 1 })).travel, 0);
});

test("feeFor: zone n is the n-th Resa row; zone 0, no zone or a missing row is no fee", () => {
  assert.equal(feeFor(items, 1), 12);
  assert.equal(feeFor(items, 3), 11);
  assert.equal(feeFor(items, 0), null);
  assert.equal(feeFor(items, null), null);
  assert.equal(feeFor(items.filter((i) => i.id !== 11), 3), null); // only two Resa rows
});

test("inside only adds where the kind has an inside price, unknown ids add nothing", () => {
  const q = quote(items, pick({ qty: { 9: 3, 777: 5 }, inside: ["Glasräcke"] }));
  assert.equal(q.gross, 120);
  assert.equal(q.lines.length, 1);
  assert.equal(quote(items, NOTHING).windows, null);
});

test("readPicked reads the form and rejects bad numbers", () => {
  const form = new FormData();
  form.append("win_1", "8");
  form.append("win_2", "0");
  form.append("inside", "Bottenvåning");
  form.append("inside", "Resa"); // the travel fee is never cleaned inside
  form.append("frameless", "1");
  form.append("rut", "1");
  form.append("amount_30", "1 200");
  form.append("amount_31", "");
  form.append("travel", "13");
  assert.deepEqual(readPicked(form), { qty: { 1: 8 }, amounts: { 30: 1200 }, inside: ["Bottenvåning"], frameless: true, rut: true, travel: 13 });
  assert.equal(readPicked(new FormData()).travel, null); // no Resa
  const odd = new FormData();
  odd.append("travel", "x");
  assert.equal(typeof readPicked(odd), "string");
  for (const bad of ["-1", "1000", "2.5", "tre"]) {
    const f = new FormData();
    f.append("win_1", bad);
    assert.equal(typeof readPicked(f), "string", bad);
  }
  for (const bad of ["-50", "100001", "9,5"]) {
    const f = new FormData();
    f.append("amount_32", bad);
    assert.equal(typeof readPicked(f), "string", bad);
  }
});

test("a saved copy fills the picker again, travel and RUT included", () => {
  const picked = { qty: { 1: 8, 5: 4 }, amounts: { 30: 300, 31: 120, 32: 50 }, inside: ["Bottenvåning"], frameless: true, rut: false, travel: 11 };
  assert.deepEqual(pickedOf(quote(items, picked).windows), picked);
  assert.deepEqual(pickedOf(null), NOTHING);
});

test("RUT with 50 % and 30 % rows and a rabatt is exact (no 1 kr lost to decimals)", () => {
  // 5 windows 350 kr (50 %) + Trädgårdsarbete 100 kr (30 %) - Rabatt 150. 300 of 450 kr labour is left:
  // 350 * 300/450 * 50 % = 116.67 -> 116, and 100 * 300/450 * 30 % = exactly 20 (decimals gave 19.9999 -> 19).
  const q = quote(items, pick({ qty: { 1: 5 }, amounts: { 33: 100, 32: 150 } }));
  assert.equal(q.rut, 136);
  assert.equal(q.toPay, 450 - 150 - 136);
  // Rounded once for the sum, not per share: 111 kr at 50 % (55.5) + 105 kr at 30 % (31.5) is exactly 87.
  assert.equal(quote(items, pick({ qty: { 8: 1 }, amounts: { 33: 105 } })).rut, 87);
});

test("samePicked ignores order, but not a changed count or choice", () => {
  const a = pick({ qty: { 1: 8, 5: 4 }, inside: ["Ovanvåning", "Bottenvåning"] });
  const b = pick({ qty: { 5: 4, 1: 8 }, inside: ["Bottenvåning", "Ovanvåning"] });
  assert.equal(samePicked(a, b), true);
  assert.equal(samePicked(a, { ...b, qty: { 1: 9, 5: 4 } }), false);
  assert.equal(samePicked(a, { ...b, travel: 11 }), false);
  assert.equal(samePicked(a, { ...b, amounts: { 31: 100 } }), false);
});

test("Övrigt: each row its own RUT, material none, a rabatt comes off the labour before RUT", () => {
  // 8 windows = 560 labour. Extra work 200 (50 %), material 100 (no RUT), rabatt 60.
  const q = quote(items, pick({ qty: { 1: 8 }, amounts: { 30: 200, 31: 100, 32: 60 } }));
  assert.equal(q.gross, 860); // 560 + 200 + 100
  assert.equal(q.rut, 350); // (560 + 200 - 60) / 2
  assert.equal(q.toPay, 450); // 860 - 60 - 350
  // Saved as lines: windows, then Övrigt added, then the rabatt.
  assert.deepEqual(q.windows.lines.map((l) => [l.item, l.unit, !!l.discount]), [[1, 70, false], [30, 200, false], [31, 100, false], [32, 60, true]]);
  // A 30 % row in Övrigt: 300 kr gives 90 kr RUT next to the windows' 280.
  assert.equal(quote(items, pick({ qty: { 1: 8 }, amounts: { 33: 300 } })).rut, 280 + 90);
  // Övrigt is not windows: no minutes, and utan fönsterram never takes 20 % of it.
  assert.equal(quote(items, pick({ qty: { 1: 8 }, amounts: { 30: 200 }, frameless: true })).discount, 112);
  assert.equal(quote(items, pick({ amounts: { 30: 200 } })).hasWindows, false);
  // A rabatt bigger than the labour stops at the labour; material is still paid.
  const big = quote(items, pick({ qty: { 1: 1 }, amounts: { 31: 100, 32: 5000 } }));
  assert.equal(big.rabatt, 70);
  assert.equal(big.toPay, 100);
  // An amount for a row that is not in Övrigt (or not in the list) adds nothing.
  assert.equal(quote(items, pick({ qty: { 1: 1 }, amounts: { 1: 999, 77: 50 } })).toPay, 35);
});

test("parsePriceRows reads the Prislista form row by row and refuses bad input", () => {
  const form = (rows) => {
    const f = new FormData();
    for (const r of rows) for (const [k, v] of Object.entries(r)) f.append(k, v);
    return f;
  };
  const row = { id: "1", section: "Bottenvåning", name: "Ordinarie", price_out: "70", price_in: "", rut: "1", active: "1", discount: "1" };
  const fresh = { id: "", section: "Resa", name: "Resa", price_out: "150", price_in: "99", rut: "1", active: "0", discount: "0" };
  const empty = { id: "", section: "Uterum", name: "", price_out: "", price_in: "", rut: "1", active: "1", discount: "0" };
  const tabs = new Map(["Bottenvåning", "Uterum", "Resa"].map((t) => [t, t]));
  const rows = parsePriceRows(form([row, fresh, empty]), tabs);
  assert.equal(rows.length, 2); // the empty new row is skipped
  // discount only counts in Övrigt.
  assert.deepEqual(rows[0], { id: 1, section: "Bottenvåning", name: "Ordinarie", price_out: 70, price_in: null, rut: true, rut_percent: 50, discount: false, active: true, sort: 0 });
  // Travel: never RUT, never an inside price, and never hidden (a Resa zone is always shown, even sent as 0).
  assert.deepEqual(rows[1], { id: null, section: "Resa", name: "Resa", price_out: 150, price_in: null, rut: false, rut_percent: 50, discount: false, active: true, sort: 1 });
  // Övrigt: no price (0), a rabatt never has RUT.
  const ovr = new Map([["Övrigt", "Övrigt"]]);
  const cut = parsePriceRows(form([{ ...row, id: "", section: "Övrigt", name: "Rabatt", price_out: "0", rut: "50", discount: "1" }]), ovr)[0];
  assert.deepEqual([cut.price_out, cut.price_in, cut.rut, cut.discount], [0, null, false, true]);
  assert.equal(parsePriceRows(form([{ ...row, id: "", section: "Övrigt", name: "", price_out: "0", discount: "0" }]), ovr).length, 0);
  assert.equal(parsePriceRows(form([{ ...row, rut: "30" }]), tabs)[0].rut_percent, 30);
  // 0 is "–": inside 0 = not cleaned inside; an empty price ("–" in the form) is saved as 0.
  const zero = parsePriceRows(form([{ ...row, price_out: "0", price_in: "0" }]), tabs)[0];
  assert.deepEqual([zero.price_out, zero.price_in, zero.active], [0, null, true]);
  assert.equal(parsePriceRows(form([{ ...row, price_out: "" }]), tabs)[0].price_out, 0);
  assert.equal(parsePriceRows(form([{ ...row, rut: "30" }]), tabs)[0].rut_percent, 30);
  assert.equal(typeof parsePriceRows(form([{ ...row, rut: "40" }]), tabs), "string"); // 40 % was dropped
  assert.equal(typeof parsePriceRows(form([{ ...row, rut: "45" }]), tabs), "string"); // not a RUT share
  assert.equal(typeof parsePriceRows(form([{ ...row, price_out: "100001" }]), tabs), "string");
  assert.equal(typeof parsePriceRows(form([{ ...row, name: "" }]), tabs), "string");
  assert.equal(typeof parsePriceRows(form([{ ...row, section: "Källare" }]), tabs), "string"); // not a tab
  const short = form([row]);
  short.delete("active"); // a column missing: the rows would no longer line up
  assert.equal(typeof parsePriceRows(short, tabs), "string");
  // A Resa zone is never hidden (zone n is the n-th row): a hidden one would move every customer to the next zone's price.
  assert.equal(parsePriceRows(form([{ ...row, section: "Resa", name: "Zon 1", active: "0" }]), new Map([["Resa", "Resa"]]))[0].active, true);
  // A renamed tab: its rows are saved with the new name.
  assert.equal(parsePriceRows(form([row]), new Map([["Bottenvåning", "Nedervåning"]]))[0].section, "Nedervåning");
});

test("RUT per row: a 30 % kind next to a 50 % kind, each at its own share", () => {
  const mixed = items.map((i) => (i.id === 5 ? { ...i, rut_percent: 30 } : i));
  // 8 ordinary windows 560 (50 %) and 4 high ones 360 (30 %).
  const q = quote(mixed, pick({ qty: { 1: 8, 5: 4 } }));
  assert.equal(q.rut, 280 + 108);
  assert.equal(q.toPay, 920 - 388);
  assert.equal(q.windows.lines.find((l) => l.item === 5).rutPercent, 30);
  assert.deepEqual(rutPercentsOf(q.windows.lines), [50, 30]);
  // A rabatt is shared by size: 92 off 920 is 56 off the 50 % part and 36 off the 30 % part.
  assert.equal(quote(mixed, pick({ qty: { 1: 8, 5: 4 }, amounts: { 32: 92 } })).rut, 252 + 97);
  // 30 % is its own share (560 → 168); a share that does not exist (40 was dropped) counts as 50.
  assert.equal(quote(items.map((i) => ({ ...i, rut_percent: 30 })), pick({ qty: { 1: 8 } })).rut, 168);
  assert.equal(quote(items.map((i) => ({ ...i, rut_percent: 40 })), pick({ qty: { 1: 8 } })).rut, 280);
  assert.equal(quote(items.map((i) => ({ ...i, rut_percent: 45 })), pick({ qty: { 1: 8 } })).rut, 280);
});

test("a tab's own frames setting decides utan fönsterram", () => {
  const own = [{ id: 20, section: "Garage", name: "Port", price_out: 100, price_in: null, rut: true, frames: false }];
  assert.equal(quote(own, pick({ qty: { 20: 1 }, frameless: true })).discount, 0);
  assert.equal(quote([{ ...own[0], frames: true }], pick({ qty: { 20: 1 }, frameless: true })).discount, 20);
  assert.deepEqual(tabsOf(items), ["Bottenvåning", "Ovanvåning", "Uterum", "Glasräcke", "Solpaneler"]); // without Resa and Övrigt
});

test("parsePriceTabs: rename, new and removed tabs; Resa stays as it is", () => {
  const form = (tabs) => {
    const f = new FormData();
    for (const t of tabs) for (const [k, v] of Object.entries(t)) f.append(`tab_${k}`, v);
    return f;
  };
  const tab = (key, name, more = {}) => ({ key, name, frames: "1", remove: "0", ...more });
  const tabs = parsePriceTabs(form([tab("Bottenvåning", " Nedervåning "), tab("new:1", "Garage", { frames: "0" }), tab("Uterum", "Uterum", { remove: "1" }), tab("Resa", "Resa")]));
  assert.deepEqual(tabs, [
    { key: "Bottenvåning", name: "Nedervåning", frames: true, remove: false, sort: 0 },
    { key: "new:1", name: "Garage", frames: false, remove: false, sort: 1 },
    { key: "Uterum", name: "Uterum", frames: true, remove: true, sort: 2 },
    { key: "Resa", name: "Resa", frames: false, remove: false, sort: 99 },
  ]);
  // A new tab taken away before saving is simply not there.
  assert.equal(parsePriceTabs(form([tab("new:2", "", { remove: "1" })])).length, 0);
  for (const bad of [[tab("Resa", "Bil")], [tab("Resa", "Resa", { remove: "1" })], [tab("new:1", "resa")], [tab("Övrigt", "Annat")], [tab("new:1", "övrigt")], [tab("a", "Hus"), tab("b", "hus")], [tab("a", "")]]) {
    assert.equal(typeof parsePriceTabs(form(bad)), "string", JSON.stringify(bad));
  }
});

test("typedRabatt: a rabatt bigger than the labour with RUT is caught (the server refuses it)", () => {
  // 2 solar panels without RUT (1 000 kr) and a typed Rabatt of 100: there is no labour with RUT to take it from.
  const solar = quote(items, pick({ qty: { 10: 2 }, amounts: { 32: 100 } }));
  assert.equal(solar.rabatt, 0);
  assert.ok(typedRabatt(solar.lines) > solar.rabatt);
  // 2 windows (140 kr with RUT) and Rabatt 100: all of it is taken off, nothing to refuse.
  const windows = quote(items, pick({ qty: { 1: 2 }, amounts: { 32: 100 } }));
  assert.equal(windows.rabatt, 100);
  assert.equal(typedRabatt(windows.lines), windows.rabatt);
});

test("afterRut: the price list on /priser shows what quote() charges for one window", () => {
  // Odd prices at every RUT level: quote() rounds the RUT down, so 99 kr at 30 % is 70 kr, never 69.
  for (const [sek, pct] of [[99, 30], [75, 50], [71, 30], [125, 50], [1, 30]]) {
    const row = { id: 1, section: "Bottenvåning", name: "Fönster", price_out: sek, price_in: null, rut: true, rut_percent: pct };
    assert.equal(afterRut(sek, pct), quote([row], { ...NOTHING, qty: { 1: 1 } }).toPay, `${sek} kr at ${pct} %`);
  }
});

test("insideAfterRut: the outside and inside prices on /priser add up to what quote() charges for both", () => {
  // quote() rounds the RUT once over both sides: 75 + 25 at 50 % is 50 kr, not 38 + 13 = 51.
  for (const [out, inn, pct] of [[75, 25, 50], [75, 50, 50], [99, 41, 30], [71, 33, 30]]) {
    const row = { id: 1, section: "Bottenvåning", name: "Fönster", price_out: out, price_in: inn, rut: true, rut_percent: pct };
    const both = quote([row], { ...NOTHING, qty: { 1: 1 }, inside: ["Bottenvåning"] }).toPay;
    assert.equal(afterRut(out, pct) + insideAfterRut(out, inn, pct), both, `${out} + ${inn} kr at ${pct} %`);
  }
});

test("windowsOnly: gutters, barge boards and solar panels count for the visit's time, not as fönster", () => {
  const line = (section, qty) => ({ section, item: 1, name: section, qty, unit: 100, rut: true });
  const lines = [line("Bottenvåning", 4), line("Solpaneler", 6), line("Hängrännor", 1), line("Vindskivor", 2), line("Resa", 1)];
  assert.equal(windowCount(lines), 13); // the visit's time: every window, panel and gutter, never Resa
  assert.equal(windowCount(windowsOnly(lines)), 4); // "4 fönster"
  assert.equal(windowCount(windowsOnly([line("Hängrännor", 1)])), 0); // only gutters: no fönster
});
