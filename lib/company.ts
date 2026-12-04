// @map The company's facts. `company` holds the starting values; the ones shown on the public site come from
// companyFrom(): what was saved in Inställningar > Företagsuppgifter (settings table, read by getCompany in
// lib/settings.ts), else these. Pure (no database), so tests/company.test.mjs can check it.
import { cleanPhone } from "@/lib/customerRules";

export const company = {
  name:  "Demo Fönsterputs AB",
  orgNr: "000000-0000",
  phone: "070-174 06 00", // written the Swedish way for a mobile number
  email: "info@example.com",
  address: "Exempelgatan 1, 25449 Helsingborg",
  region: "Skåne",
  google: "https://example.com/reviews", // the Google Business profile (reviews)
  facebook: "", // none yet: the icon shows, but links nowhere until one is saved
  instagram: "https://www.instagram.com/example/",
  tiktok: "", // none yet: the icon shows, but links nowhere until one is saved
  web: "https://example.com", // the public address
};

// The settings keys of the facts that can be changed in Inställningar > Företagsuppgifter.
export const COMPANY_KEYS = {
  phone: "company_phone",
  email: "company_email",
  street: "company_street",
  postcode: "company_postcode",
  city: "company_city",
  orgNr: "company_org_nr",
  google: "company_google",
  facebook: "company_facebook",
  instagram: "company_instagram",
  tiktok: "company_tiktok",
} as const;

export type CompanyInfo = {
  name: string;
  region: string;
  web: string;
  phone: string; // as typed, "070-174 06 00"
  tel: string; // for tel: links, "+46701740600"
  email: string;
  street: string; // "Exempelgatan 1"
  postcode: string; // five digits, "25449"
  postcodeShown: string; // "254 49"
  city: string; // "Helsingborg"
  address: string; // "Exempelgatan 1, 254 49 Helsingborg"
  orgNr: string;
  google: string;
  facebook: string; // "" when there is none
  instagram: string; // "" when there is none
  tiktok: string;
};

// "070-123 45 67" -> "+46701234567"; any Swedish number (mobile or landline) for tel: links.
export function telOf(phone: string) {
  const local = cleanPhone(phone);
  return /^0\d+$/.test(local) ? `+46${local.slice(1)}` : local;
}

// The starting address, split once: "Exempelgatan 1, 25449 Helsingborg".
const [START_STREET, START_TOWN] = company.address.split(", ");

// saved: key -> value from the settings table. A needed fact that is empty or missing falls back to the starting
// one, so the site never shows a blank. The social links may be empty: only one never saved falls back, so a link
// saved empty is taken away.
export function companyFrom(saved: Map<string, string>): CompanyInfo {
  const get = (key: string, fallback: string) => saved.get(key)?.trim() || fallback;
  const optional = (key: string, fallback: string) => saved.get(key)?.trim() ?? fallback;
  const phone = get(COMPANY_KEYS.phone, company.phone);
  const street = get(COMPANY_KEYS.street, START_STREET);
  const postcode = get(COMPANY_KEYS.postcode, START_TOWN.slice(0, 5)).replace(/\s/g, "");
  const city = get(COMPANY_KEYS.city, START_TOWN.slice(6));
  const postcodeShown = `${postcode.slice(0, 3)} ${postcode.slice(3)}`;
  return {
    name: company.name,
    region: company.region,
    web: company.web,
    phone,
    tel: telOf(phone),
    email: get(COMPANY_KEYS.email, company.email),
    street,
    postcode,
    postcodeShown,
    city,
    address: `${street}, ${postcodeShown} ${city}`,
    orgNr: get(COMPANY_KEYS.orgNr, company.orgNr),
    google: get(COMPANY_KEYS.google, company.google),
    facebook: optional(COMPANY_KEYS.facebook, company.facebook),
    instagram: optional(COMPANY_KEYS.instagram, company.instagram),
    tiktok: optional(COMPANY_KEYS.tiktok, company.tiktok),
  };
}

// An org.nr is ten digits as NNNNNN-NNNN. A Google link must be a real https address.
export const orgNrOk = (v: string) => /^\d{6}-\d{4}$/.test(v.trim());
export function linkOk(v: string) {
  try {
    return new URL(v.trim()).protocol === "https:";
  } catch {
    return false;
  }
}
