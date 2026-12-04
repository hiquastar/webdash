// @map Tests for the travel zones (lib/travel.ts): which Resa zone a postcode gets, and "Nej" outside Skåne.
import { test } from "node:test";
import assert from "node:assert/strict";
import { travelZone } from "../lib/travel.ts";
import { lookupPostcode } from "../lib/postnummer.ts";

const zoneOf = (code) => travelZone(lookupPostcode(code));

test("travelZone: Helsingborg 0, around it 1, Lund 2, Malmö 3", () => {
  assert.equal(zoneOf("25225"), 0); // Helsingborg
  assert.equal(zoneOf("25270"), 1); // Råå, Helsingborg kommun
  assert.equal(zoneOf("26331"), 1); // Höganäs
  assert.equal(zoneOf("22100"), 2); // Lund
  assert.equal(zoneOf("21115"), 3); // Malmö
});

test("travelZone: outside Skåne or unknown is null (the site says Nej)", () => {
  assert.equal(zoneOf("41101"), null); // Göteborg
  assert.equal(zoneOf("26700"), null); // not a postcode
  assert.equal(travelZone(null), null);
});
