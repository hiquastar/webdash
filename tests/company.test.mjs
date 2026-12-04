// @map Tests for the company facts of the public site (lib/company.ts): saved values from Inställningar >
// Företagsuppgifter win, empty ones fall back to the starting facts, and the tel: link and address are built right.
import { test } from "node:test";
import assert from "node:assert/strict";
import { company, companyFrom, linkOk, orgNrOk, telOf } from "../lib/company.ts";

test("companyFrom: nothing saved gives the starting facts", () => {
  const c = companyFrom(new Map());
  assert.equal(c.phone, company.phone);
  assert.equal(c.tel, "+46701740600"); // worked out from the phone by telOf
  assert.equal(c.email, company.email);
  assert.equal(c.street, "Exempelgatan 1");
  assert.equal(c.postcode, "25449");
  assert.equal(c.postcodeShown, "254 49");
  assert.equal(c.city, "Helsingborg");
  assert.equal(c.address, "Exempelgatan 1, 254 49 Helsingborg");
  assert.equal(c.instagram, company.instagram);
  assert.equal(c.tiktok, "");
  assert.equal(c.facebook, ""); // none yet
});

test("companyFrom: saved values win, an empty one falls back", () => {
  const c = companyFrom(
    new Map([
      ["company_phone", "042-12 34 56"],
      ["company_email", "info@example.com"],
      ["company_postcode", "252 25"],
      ["company_city", "   "],
      ["company_tiktok", "https://www.tiktok.com/@exempel"],
      ["company_facebook", "https://www.facebook.com/exempel"],
    ]),
  );
  assert.equal(c.phone, "042-12 34 56");
  assert.equal(c.tel, "+4642123456");
  assert.equal(c.email, "info@example.com");
  assert.equal(c.postcode, "25225");
  assert.equal(c.city, "Helsingborg");
  assert.equal(c.address, "Exempelgatan 1, 252 25 Helsingborg");
  assert.equal(c.tiktok, "https://www.tiktok.com/@exempel");
  assert.equal(c.facebook, "https://www.facebook.com/exempel");
});

test("companyFrom: Instagram or TikTok saved empty stays empty, so a link can be taken away", () => {
  const c = companyFrom(new Map([["company_instagram", ""], ["company_tiktok", "  "]]));
  assert.equal(c.instagram, "");
  assert.equal(c.tiktok, "");
});

test("telOf, orgNrOk, linkOk", () => {
  assert.equal(telOf("070-174 06 00"), "+46701740600");
  assert.equal(telOf("+46 70 174 06 00"), "+46701740600");
  assert.ok(orgNrOk("000000-0000"));
  assert.ok(!orgNrOk("0000000000"));
  assert.ok(linkOk("https://example.com/reviews"));
  assert.ok(!linkOk("http://example.com"));
  assert.ok(!linkOk("inte en länk"));
});
