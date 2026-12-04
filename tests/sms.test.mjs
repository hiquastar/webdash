// @map Tests for the confirmation SMS (lib/sms.ts): the phone number in +46 form, the text, and that nothing is
// sent (no fetch at all) without the 46elks secrets or a sender.
import { test } from "node:test";
import assert from "node:assert/strict";
import { confirmText, sendSms, toE164 } from "../lib/sms.ts";

test("toE164: a Swedish mobile becomes +46, anything else null", () => {
  assert.equal(toE164("070-123 45 67"), "+46701234567");
  assert.equal(toE164("+46 70 123 45 67"), "+46701234567");
  assert.equal(toE164("042-12 34 56"), null); // a landline cannot get an SMS
  assert.equal(toE164(""), null);
});

test("confirmText: first name, day and time in Swedish time", () => {
  // 08:00 UTC on 24 November 2026 is 09:00 in Sweden (winter time), a Tuesday.
  assert.equal(confirmText("Anna", "2026-11-24T08:00:00.000Z"), "Hej Anna! Vi kommer tisdag 24 november kl. 09:00. Demo Fönsterputs");
});

test("sendSms: no secrets or no sender, nothing is sent", async () => {
  const before = globalThis.fetch;
  let called = false;
  globalThis.fetch = async () => ((called = true), new Response("{}"));
  delete process.env.ELKS_API_USER;
  delete process.env.ELKS_API_PASSWORD;
  assert.equal(await sendSms("Demo", "+46701234567", "Hej"), false);
  process.env.ELKS_API_USER = "u";
  process.env.ELKS_API_PASSWORD = "p";
  assert.equal(await sendSms("", "+46701234567", "Hej"), false);
  assert.equal(called, false);
  assert.equal(await sendSms("Demo", "+46701234567", "Hej"), true);
  assert.equal(called, true);
  globalThis.fetch = before;
  delete process.env.ELKS_API_USER;
  delete process.env.ELKS_API_PASSWORD;
});
