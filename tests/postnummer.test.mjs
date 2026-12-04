// @map Tests for the postcode and ort look-ups (lib/postnummer.ts): which kommun a customer counts in when only
// the ort is known. the owner's rule: missing is better than wrong. Run: npm test.

import { test } from "node:test";
import assert from "node:assert/strict";
import { lookupOrt, lookupPostcode } from "../lib/postnummer.ts";

test("lookupPostcode: a known postcode gives its ort and kommun", () => {
  assert.equal(lookupPostcode("252 70")?.ort, "Råå");
  assert.equal(lookupPostcode("252 70")?.kommun, "Helsingborg");
  assert.equal(lookupPostcode("00000"), null);
});

test("lookupOrt: a name in two kommuner gets the one with most postcodes, a tie gets nothing", () => {
  assert.equal(lookupOrt("Råå")?.kommun, "Helsingborg");
  assert.equal(lookupOrt(" munka-ljungby ")?.kommun, "Ängelholm"); // 10 postcodes there, 1 in Laholm
  assert.equal(lookupOrt("Hasslarp"), null); // 1 in Helsingborg, 1 in Ängelholm: unknown, not a guess
  assert.equal(lookupOrt(""), null);
});
