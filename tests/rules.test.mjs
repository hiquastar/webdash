// @map Tests for the rules that are easy to get wrong: personnummer, Swedish booking times and customer search.
// Run: npm test   (Node 24 runs the .ts files directly, no test library needed)
// Relative imports here on purpose: plain Node does not know the "@/" alias.
process.env.TZ = "Asia/Ho_Chi_Minh"; // pretend the phone is set to Vietnam time: bookings must still be Swedish

import { test } from "node:test";
import assert from "node:assert/strict";
import { accountRule, cleanPersonnummer, contactProblems, fullName, RULES, splitName } from "../lib/customerRules.ts";

test("Konto: only the name is required, the rest is checked only when filled in", () => {
  assert.equal(accountRule("first_name", ""), "Skriv förnamn.");
  assert.equal(accountRule("phone", ""), null);
  assert.equal(accountRule("address", " "), null);
  assert.equal(accountRule("phone", "123"), "Skriv ett svenskt nummer, t.ex. 0701234567.");
  assert.equal(accountRule("postal_code", "252 25"), null);
  // Personnummer: may stay empty; 10 digits (ÅÅMMDD-XXXX) are fine, a wrong check digit is not.
  assert.equal(accountRule("personnummer", ""), null);
  assert.equal(accountRule("personnummer", "121212-1212"), null);
  assert.equal(accountRule("personnummer", "19121212-1213"), "Personnumret stämmer inte. Kolla siffrorna.");
});

test("förnamn and efternamn: both needed, joined into the full name, old names get a suggested split", () => {
  assert.equal(RULES.first_name(" "), "Skriv förnamn.");
  assert.equal(RULES.last_name(""), "Skriv efternamn.");
  assert.equal(RULES.first_name("Anna Maria"), null);
  assert.equal(fullName(" Anna Maria ", " Svensson "), "Anna Maria Svensson");
  assert.deepEqual(splitName("Anna Maria Svensson"), { first: "Anna Maria", last: "Svensson" });
  assert.deepEqual(splitName("Cher"), { first: "Cher", last: "" });
});
import { partsOf, toIso } from "../lib/when.ts";
import { matches, ownNumber, searchDigits } from "../lib/fold.ts";

test("server search: +46 is 0, and a number starting with 0 is never a job or customer number", () => {
  assert.equal(searchDigits("+46 70 174 06 05"), "0701740605");
  assert.equal(searchDigits("0046 70-174"), "070174");
  // The 0 after the country code, typed or in brackets, is dropped, as when the number is saved (cleanPhone).
  assert.equal(searchDigits("+46 (0)70 123"), "070123");
  assert.equal(searchDigits("+46 070 123"), "070123");
  // Kunder (matches) takes the same ways of writing a number.
  assert.equal(matches("+46 (0)70 123", [], ["0701234567"]), true);
  assert.equal(matches("(070) 123", [], ["0701234567"]), true);
  assert.equal(ownNumber("#1253"), 1253);
  assert.equal(ownNumber("0701740"), null); // part of a phone number: searched as one
  assert.equal(ownNumber("12345678"), null); // too long: a phone or personnummer
});

test("customer search: text without å ä ö, numbers however they are written", () => {
  const texts = ["Test Testsson", "Södra Exempelgatan 29", "253 09", "Helsingborg", "test@example.com"];
  const numbers = ["0701740605", "19121212-1212", "253 09", "1031"];
  const hit = (q) => matches(q, texts, numbers);
  assert.ok(hit("sodra exem"));
  assert.ok(hit("test@ex"));
  assert.ok(hit("070-174 06 05")); // phone with dashes and spaces
  assert.ok(hit("+46 70 174")); // phone written the international way
  assert.ok(hit("121212-1212")); // 10 digit personnummer finds the 12 digit one
  assert.ok(hit("25309")); // postcode without the space
  assert.ok(hit("1031")); // kundnummer
  assert.ok(!hit("Malmö"));
  assert.ok(!hit("9999"));
});

test("personnummer: every way of typing becomes 12 digits", () => {
  const now = new Date("2026-10-17T12:00:00Z");
  assert.equal(cleanPersonnummer("19121212-1212", now), "191212121212");
  assert.equal(cleanPersonnummer("121212-1212", now), "201212121212"); // "-": under 100 years old
  assert.equal(cleanPersonnummer("121212+1212", now), "191212121212"); // "+": 100 or older
  assert.equal(cleanPersonnummer("12-12", now), "");
  // The whole date decides the century: on 19 October 2026 a birthday on 15 December '26 must be 1926.
  const autumn = new Date(2026, 9, 19);
  assert.equal(cleanPersonnummer("261215-1234", autumn), "192612151234");
  assert.equal(cleanPersonnummer("261019-1234", autumn), "202610191234"); // born today
  assert.equal(cleanPersonnummer("260101-1234", autumn), "202601011234");
});

test("personnummer: the check digit catches a typo", () => {
  assert.equal(RULES.personnummer("19121212-1212"), null);
  assert.notEqual(RULES.personnummer("19121212-1213"), null);
  assert.notEqual(RULES.personnummer("19121332-1212"), null); // no 32nd day
});

test("booking time is Swedish time, whatever the device says", () => {
  assert.equal(toIso("2026-10-19", 9, 0), "2026-10-19T07:00:00.000Z"); // summer time, UTC+2
  assert.equal(toIso("2026-12-01", 9, 0), "2026-12-01T08:00:00.000Z"); // winter time, UTC+1
  // Opening Flytta and saving without a change keeps the same moment.
  const p = partsOf("2026-10-19T07:00:00.000Z");
  assert.equal(toIso(p.day, p.hour, p.minute), "2026-10-19T07:00:00.000Z");
});

test("contact form: name and message needed, plus a phone or an e-mail", () => {
  const ok = { name: "Anna", phone: "0701234567", email: "", message: "Hej" };
  assert.deepEqual(contactProblems(ok), {});
  assert.deepEqual(contactProblems({ ...ok, phone: "", email: "anna@example.com" }), {});
  assert.equal(contactProblems({ ...ok, phone: "" }).phone, "Skriv telefon eller e-post, så vi kan svara.");
  assert.equal(contactProblems({ ...ok, email: "nope" }).email, "Ogiltig e-postadress.");
  assert.equal(contactProblems({ ...ok, name: " " }).name, "Skriv ditt namn.");
  assert.equal(contactProblems({ ...ok, message: "" }).message, "Skriv ett meddelande.");
});
