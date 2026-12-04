// @map The rules for a new customer's details. Used twice, with the same words:
// in the browser (a message under the field as soon as you leave it) and on the server (never trust the browser).
// Each check returns the message to show, or null when the value is fine.

export type CustomerField = "first_name" | "last_name" | "personnummer" | "phone" | "email" | "address" | "postal_code" | "city";

// The full name kept in customers.name (lists, search, sorting): "Anna" + "Svensson" -> "Anna Svensson".
export const fullName = (first: string, last: string) => `${first.trim()} ${last.trim()}`.trim();

// A suggestion for an old customer saved before förnamn/efternamn existed: the last word is the efternamn.
// Only shown in the edit form for staff to check, never saved by itself ("Anna Maria Svensson" is ambiguous).
export function splitName(name: string) {
  const words = name.trim().split(/\s+/);
  return words.length < 2 ? { first: name.trim(), last: "" } : { first: words.slice(0, -1).join(" "), last: words[words.length - 1] };
}

// "19121212-1212", "121212-1212", "191212121212" -> "191212121212" (always 12 digits), or "" if it cannot be read.
// A 10 digit number gets its century from the age: "-" means under 100 years old, "+" means 100 or older.
export function cleanPersonnummer(raw: string, now = new Date()) {
  const v = raw.replace(/\s/g, "");
  const m = /^(\d{2})?(\d{6})([-+]?)(\d{4})$/.exec(v);
  if (!m) return "";
  const [, century, date, sep, last] = m;
  if (century) return `${century}${date}${last}`;
  const yy = Number(date.slice(0, 2));
  const thisYear = now.getFullYear();
  let year = Math.floor(thisYear / 100) * 100 + yy;
  // The whole date decides, not only the year: on 2026-10-19 "261215" is 1926 (2026-12-15 has not come yet).
  const today = `${thisYear}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
  if (`${year}${date.slice(2)}` > today) year -= 100;
  if (sep === "+") year -= 100;
  return `${year}${date.slice(2)}${last}`;
}

// The last digit is a check digit (the Luhn formula), so most typing mistakes are caught.
function luhnOk(ten: string) {
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    let d = Number(ten[i]) * (i % 2 === 0 ? 2 : 1);
    if (d > 9) d -= 9;
    sum += d;
  }
  return sum % 10 === 0;
}

function personnummerOk(twelve: string) {
  const y = Number(twelve.slice(0, 4));
  const mo = Number(twelve.slice(4, 6));
  // Samordningsnummer add 60 to the day.
  const d = Number(twelve.slice(6, 8)) % 60;
  const date = new Date(Date.UTC(y, mo - 1, d));
  const realDate = date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
  return realDate && luhnOk(twelve.slice(2));
}

// "070-174 06 05", "+46 70 174 06 05", "+46 (0)70 174 06 05" -> "0701740605". Swedish numbers only.
// The one rule for a typed phone number: saving (here) and searching (searchDigits in lib/fold.ts).
export function cleanPhone(raw: string) {
  const digits = raw.replace(/[\s\-()./]/g, "");
  // After the country code the 0 of the area code is dropped, also when it was typed ("+46 070 ...").
  const local = (rest: string) => `0${rest.replace(/^0/, "")}`;
  return digits.startsWith("+46") ? local(digits.slice(3)) : digits.startsWith("0046") ? local(digits.slice(4)) : digits;
}

export const RULES: Record<CustomerField, (value: string) => string | null> = {
  // The order here is the order of the form (the first problem gets the focus): personnummer first.
  // Required: needed for RUT-avdrag. A real date and a correct check digit.
  personnummer: (v) => {
    if (!v.trim()) return "Personnummer behövs (för RUT-avdrag).";
    const p = cleanPersonnummer(v);
    if (!p) return "Skriv ÅÅÅÅMMDD-XXXX, t.ex. 19121212-1212.";
    return personnummerOk(p) ? null : "Personnumret stämmer inte. Kolla siffrorna.";
  },
  first_name: (v) => (!v.trim() ? "Skriv förnamn." : v.trim().length > 80 ? "Förnamnet är för långt." : null),
  last_name: (v) => (!v.trim() ? "Skriv efternamn." : v.trim().length > 80 ? "Efternamnet är för långt." : null),
  // Required. Mobile 07x (10 digits) or a landline 0xx (8 to 10 digits).
  phone: (v) => {
    if (!v.trim()) return "Telefonnummer behövs.";
    return /^0\d{7,9}$/.test(cleanPhone(v)) ? null : "Skriv ett svenskt nummer, t.ex. 0701234567.";
  },
  // Required, and it must look like an e-mail. 254 characters is the most an e-mail address can be.
  email: (v) => {
    if (!v.trim()) return "E-post behövs.";
    if (v.trim().length > 254) return "E-postadressen är för lång.";
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) ? null : "Ogiltig e-postadress.";
  },
  // Required. A street name and a house number, like "Storgatan 3".
  address: (v) => {
    if (!v.trim()) return "Adress behövs.";
    if (v.trim().length > 120) return "Adressen är för lång.";
    return /\p{L}{2,}.*\d/u.test(v.trim()) ? null : "Skriv gata och nummer, t.ex. Storgatan 3.";
  },
  // Required, five digits ("252 25" is fine).
  postal_code: (v) => {
    const d = v.replace(/\s/g, "");
    if (!d) return "Postnummer behövs.";
    return /^\d{5}$/.test(d) ? null : "Postnumret ska vara 5 siffror.";
  },
  // Required: the town (postort), like Helsingborg or Råå. Decides the kommun in "Kunder per område".
  city: (v) => (v.trim().length > 60 ? "Orten är för lång." : /\p{L}{2,}/u.test(v.trim()) ? null : "Ort behövs."),
};

// Inställningar > Konto: the staff member's own details. The same checks as a customer's, but only the name is
// required (the rest may stay empty, and is checked only when filled in).
export const ACCOUNT_FIELDS = ["first_name", "last_name", "personnummer", "phone", "address", "postal_code", "city"] as const;
export type AccountField = (typeof ACCOUNT_FIELDS)[number];
export const accountRule = (key: AccountField, v: string) =>
  key !== "first_name" && key !== "last_name" && !v.trim() ? null : RULES[key](v);

// The first problem among all fields, or null.
export function firstProblem(values: Record<CustomerField, string>) {
  for (const key of Object.keys(RULES) as CustomerField[]) {
    const problem = RULES[key](values[key]);
    if (problem) return problem;
  }
  return null;
}

// The contact form on the public site (components/site/ContactForm.tsx and app/contact.ts).
// Name and message are needed, plus a phone or an e-mail so we can answer. Returns a message per wrong field.
export type ContactField = "name" | "phone" | "email" | "message";
export function contactProblems(v: Record<ContactField, string>) {
  const p: Partial<Record<ContactField, string>> = {};
  if (!v.name.trim()) p.name = "Skriv ditt namn.";
  else if (v.name.length > 80) p.name = "Namnet är för långt.";
  if (!v.phone.trim() && !v.email.trim()) p.phone = "Skriv telefon eller e-post, så vi kan svara.";
  const phone = v.phone.trim() && RULES.phone(v.phone);
  if (phone) p.phone = phone;
  const email = v.email.trim() && RULES.email(v.email);
  if (email) p.email = email;
  if (!v.message.trim()) p.message = "Skriv ett meddelande.";
  else if (v.message.length > 2000) p.message = "Meddelandet är för långt (högst 2000 tecken).";
  return p;
}
