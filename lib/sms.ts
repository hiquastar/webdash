// @map The confirmation SMS to a customer after Bekräfta (createBooking in app/dashboard/actions.ts), through
// 46elks' HTTP API (a Swedish SMS company, pay per message; no package). Secrets ELKS_API_USER and
// ELKS_API_PASSWORD (Cloudflare); the sender is a setting (lib/settings.ts). Tested in tests/sms.test.mjs.

import { cleanPhone } from "@/lib/customerRules";

// "070-123 45 67" -> "+46701234567". Only a Swedish mobile (07...) can get an SMS; anything else is null.
export function toE164(phone: string) {
  const local = cleanPhone(phone);
  return /^07\d{8}$/.test(local) ? `+46${local.slice(1)}` : null;
}

const day = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", weekday: "long", day: "numeric", month: "long" });
const time = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", hour: "2-digit", minute: "2-digit" });

// "Hej Anna! Vi kommer tisdag 24 november kl. 09:00. Demo Fönsterputs" (Swedish time).
export const confirmText = (firstName: string, startsAt: string) =>
  `Hej ${firstName}! Vi kommer ${day.format(new Date(startsAt))} kl. ${time.format(new Date(startsAt))}. Demo Fönsterputs`;

// Sends one SMS. false (and nothing sent) without the secrets or a sender, or when 46elks says no:
// the booking is already saved, so the caller only tells staff that the SMS did not go.
export async function sendSms(from: string, to: string, message: string): Promise<boolean> {
  // shortcut: process.env holds Cloudflare secrets live (nodejs_compat), but not .dev.vars in `next dev`, so a
  // real SMS cannot be tried locally; read getCloudflareContext().env (as lib/mail.ts) if that is ever needed.
  const user = process.env.ELKS_API_USER;
  const password = process.env.ELKS_API_PASSWORD;
  if (!user || !password || !from) return false;
  try {
    const res = await fetch("https://api.46elks.com/a1/sms", {
      method: "POST",
      headers: { Authorization: `Basic ${btoa(`${user}:${password}`)}` },
      body: new URLSearchParams({ from, to, message }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
