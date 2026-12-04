// @map Company settings changed in Inställningar (admin), stored in the settings table (lib/db/schema.ts).
// Inkorg: where booking requests from the site are e-mailed and who the confirmation SMS comes from (read by
// app/request.ts and createBooking, saved by saveRequestSettings). Företagsuppgifter: the phone, e-mail, address,
// org.nr and Google link shown on the public site (getCompany; read by the footer, the pages and the contact form,
// saved by saveCompanySettings).

import { cache } from "react";
import { getDb } from "@/lib/db";
import { settings } from "@/lib/db/schema";
import { companyFrom, type CompanyInfo } from "@/lib/company";

export type RequestSettings = { requestEmail: string; smsSender: string };

// Every saved setting, read once per request however many parts ask (footer, page, Google card ...).
// An unreadable table gives nothing saved, so the site still shows the starting facts.
const saved = cache(async () => {
  const rows = await getDb().select().from(settings).catch(() => []);
  return new Map(rows.map((r) => [r.key, r.value]));
});

// The company facts as shown on the public site.
export const getCompany = cache(async (): Promise<CompanyInfo> => companyFrom(await saved()));

// The saved values, or the defaults: the company's own e-mail, and no SMS sender (no SMS is sent).
export async function getSettings(): Promise<RequestSettings> {
  const s = await saved();
  return { requestEmail: s.get("request_email") || (await getCompany()).email, smsSender: s.get("sms_sender") ?? "" };
}

// 46elks takes a name of 3 to 11 letters or digits (shown as the sender), or a phone number verified there.
export const senderOk = (v: string) => !v || /^[A-Za-z0-9]{3,11}$/.test(v) || /^\+46\d{7,9}$/.test(v);
