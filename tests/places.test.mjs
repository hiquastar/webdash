// @map Tests for "Kunder per område" (placeTree in lib/places.ts): each street lists its customers by name (a tap
// in the sidebar opens the customer), customers without a street come under "Utan adress", last. Run: npm test.
import { test } from "node:test";
import assert from "node:assert/strict";
import { placeTree } from "../lib/places.ts";

test("every street lists its customers by name, Utan adress too", () => {
  const tree = placeTree([
    { id: "1", name: "Örjan Test", address: null, postal_code: null, city: "Bjuv" },
    { id: "2", name: "Anna Test", address: "  ", postal_code: null, city: "Bjuv" },
    { id: "3", name: "Bo Test", address: "Storgatan 3", postal_code: null, city: "Bjuv" },
  ]);
  const streets = tree.flatMap((l) => l.kommuner).flatMap((k) => k.orter).flatMap((o) => o.streets);
  const none = streets.find((s) => s.name === "Utan adress");
  assert.equal(none?.count, 2);
  assert.deepEqual(none?.people?.map((p) => p.name), ["Anna Test", "Örjan Test"]); // Swedish order: Ö last
  assert.deepEqual(streets.find((s) => s.name === "Storgatan")?.people, [{ id: "3", name: "Bo Test" }]);
});

test("streets in an ort go A to Ö by name, Utan adress last", () => {
  const at = (id, address) => ({ id, name: `Kund ${id}`, address, postal_code: null, city: "Bjuv" });
  const tree = placeTree([at("1", null), at("2", "Östergatan 1"), at("3", "Storgatan 2"), at("4", "Storgatan 5"), at("5", "Ängsvägen 3"), at("6", "Bäckgatan 9")]);
  const names = tree[0].kommuner[0].orter[0].streets.map((s) => s.name);
  // Not by count (Storgatan has 2): by name, å ä ö after z as in Swedish.
  assert.deepEqual(names, ["Bäckgatan", "Storgatan", "Ängsvägen", "Östergatan", "Utan adress"]);
});
