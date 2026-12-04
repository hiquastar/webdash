// @map Text helpers that forgive å ä ö and extra spaces. Safe in the browser (no big data files).
// Used by the Sidebar filter, TodayList, the job search, "Kunder per område" (lib/places.ts)
// and the street suggestions in AddBookingForm.

import { cleanPhone } from "@/lib/customerRules";

// "SÖDRA  Tvärgatan" -> "sodra tvargatan". Compare folded text with folded text.
export const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

// For the database search (ilike). The database cannot fold, so every a/o (with or without dots)
// becomes "_" which means "any one letter". "sodra" then finds "Södra".
// shortcut: a bit loose ("s_dr_" also finds "Sedra"), fine for 2 staff; upgrade with the unaccent extension if it matters.
export const likeFold = (s: string) => s.replace(/[aoåäö]/gi, "_");

// The digits of a typed number, the Swedish way: "+46 70 174" and "0046 70 174" are "070174" (phones are saved
// like that). One rule for every search: Kunder in the browser (matches), Jobb and Ändringslogg on the server.
// The +46 rule itself is cleanPhone's, the same as when a number is saved.
export const searchDigits = (q: string) => cleanPhone(q.trim()).replace(/\D/g, "");

// Is the search only a number (digits with spaces, dashes, brackets, dots, slashes, a leading + or #)?
// Only then is it compared with phone and personnummer: "Storgatan 1212" is an address, not the end of a phone.
export const isNumberQuery = (q: string) => /^[#\d\s+\-()./]+$/.test(q.trim());

// A job's or customer's own number ("1253", "#1253"): up to 7 digits, never starting with 0 (they start at 1001).
// A typed number starting with 0 is part of a phone number or personnummer. null: not such a number.
export const ownNumber = (q: string) => (/^#?[1-9]\d{0,6}$/.test(q) ? Number(q.replace("#", "")) : null);

// Does a search hit this thing? texts: names, addresses, e-mail (å ä ö forgiven).
// numbers: phone, personnummer, postcode, kundnummer, each compared digits to digits on its own,
// so "070-174 06 05", "+46 70 174" and "121212-1212" (a 10 digit personnummer) all find what they should.
export function matches(query: string, texts: string[], numbers: string[]) {
  const words = fold(query);
  if (!words) return true;
  if (fold(texts.join(" ")).includes(words)) return true;
  // Only for a query of digits (with spaces, dashes, brackets, dots, slashes, a leading +46): the same
  // characters cleanPhone takes away, so "+46 (0)70" and "(070) 123" are numbers here too.
  if (!isNumberQuery(words)) return false;
  const digits = searchDigits(words);
  return digits.length >= 2 && numbers.some((n) => n.replace(/\D/g, "").includes(digits));
}

// "Drottninggatan 14 B" -> "Drottninggatan". The street without the house number.
export const NO_STREET = "Utan adress"; // the "street" of a customer with no address yet
export function streetOf(address: string | null | undefined) {
  return (address ?? "").replace(/\s+\d.*$/, "").trim() || NO_STREET;
}
