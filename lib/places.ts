// @map Where a customer lives: län -> kommun -> ort (postort) -> street, for "Kunder per område" in the sidebar.
// Server only (it uses lib/postnummer.ts, all of Sweden). The kommun comes from the postcode,
// or from the ort name when the postcode is unknown. Nothing found -> "Övriga".

import { lookupOrt, lookupPostcode } from "@/lib/postnummer";
import { NO_STREET, fold, streetOf } from "@/lib/fold";

// "helsingborg" -> "Helsingborg", "munka-ljungby" -> "Munka-Ljungby"
const nice = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/(^|[\s-])\p{L}/gu, (m) => m.toUpperCase());

// people: on a street, the customers who live there (the sidebar lists them; a tap opens the customer).
type Person = { id: string; name: string };
type Count = { name: string; count: number; people?: Person[] };
type KommunNode = {
  kommun: string;
  count: number;
  orter: (Count & { streets: Count[] })[];
};
export type PlaceTree = {
  lan: string;
  count: number;
  kommuner: KommunNode[];
}[];

// A name has å ä ö (or another non-English letter).
const swedish = (x: string) => /[^\x00-\x7f]/.test(x);

// Count names by key, and remember which spelling of each key was used most.
// The key is fold(): "Södra Tvärgatan" and "sodra tvargatan" end up on the same street.
function tally() {
  const counts = new Map<string, number>();
  const spellings = new Map<string, Map<string, number>>();
  const people = new Map<string, Person[]>();
  return {
    add(name: string, person?: Person) {
      const k = fold(name);
      counts.set(k, (counts.get(k) ?? 0) + 1);
      if (person) people.set(k, [...(people.get(k) ?? []), person]);
      const sp = spellings.get(k) ?? new Map<string, number>();
      sp.set(name, (sp.get(name) ?? 0) + 1);
      spellings.set(k, sp);
    },
    list(): Count[] {
      return [...counts].map(([k, count]) => {
        // The most used spelling, and on a tie the one with å ä ö.
        const best = [...spellings.get(k)!].sort(
          (a, b) => b[1] - a[1] || Number(swedish(b[0])) - Number(swedish(a[0])),
        )[0][0];
        const who = people.get(k)?.sort((a, b) => a.name.localeCompare(b.name, "sv"));
        return who ? { name: best, count, people: who } : { name: best, count };
      });
    },
  };
}

// The streets customers already live on, each with its place. Feeds the suggestions under Adress in the
// booking form: pick a known street and the postcode and ort fill themselves, spelled like before.
export type KnownStreet = { name: string; postal_code: string; city: string };
type Row = { address: string | null; postal_code: string | null; city: string | null };

export function knownStreets(customers: Row[]): KnownStreet[] {
  const byKey = new Map<string, KnownStreet>();
  const mixed = new Set<string>(); // the same name in two places (Storgatan is everywhere)
  for (const c of customers) {
    if (!c.address?.trim()) continue;
    const here = { name: streetOf(c.address), postal_code: c.postal_code ?? "", city: c.city ? nice(c.city) : "" };
    const k = fold(here.name);
    const seen = byKey.get(k);
    if (!seen) {
      byKey.set(k, here);
      continue;
    }
    if (swedish(here.name) && !swedish(seen.name)) seen.name = here.name;
    // An older customer without a postcode learns it from one that has it.
    if (!seen.postal_code) Object.assign(seen, { postal_code: here.postal_code, city: here.city });
    else if (here.postal_code && here.postal_code !== seen.postal_code) mixed.add(k);
  }
  // Two places for one name: only the spelling is helped, the user types the postcode (no wrong guess).
  return [...byKey]
    .map(([k, s]) => (mixed.has(k) ? { ...s, postal_code: "", city: "" } : s))
    .sort((a, b) => a.name.localeCompare(b.name, "sv"));
}

// Customers grouped län -> kommun -> ort -> street, biggest first. "Övriga" always last.
export function placeTree(
  customers: {
    id: string;
    name: string;
    address: string | null;
    postal_code: string | null;
    city: string | null;
  }[],
): PlaceTree {
  const map = new Map<
    string,
    Map<string, Map<string, ReturnType<typeof tally>>>
  >();
  for (const c of customers) {
    const byCode = lookupPostcode(c.postal_code);
    // The ort the customer gave wins (an address can say Råå even if the postcode says Helsingborg).
    const ort = c.city ? nice(c.city) : (byCode?.ort ?? "Okänd ort");
    const where = byCode ?? lookupOrt(ort);
    const lan = where?.lan ?? "Övriga";
    const kommun = where?.kommun ?? "Övriga";
    const kommuner =
      map.get(lan) ?? new Map<string, Map<string, ReturnType<typeof tally>>>();
    const orter =
      kommuner.get(kommun) ?? new Map<string, ReturnType<typeof tally>>();
    const streets = orter.get(ort) ?? tally();
    streets.add(streetOf(c.address), { id: c.id, name: c.name });
    orter.set(ort, streets);
    kommuner.set(kommun, orter);
    map.set(lan, kommuner);
  }
  const byCount = (a: { count: number }, b: { count: number }) =>
    b.count - a.count;
  const lastIsOther =
    <T extends { count: number }>(name: (x: T) => string) =>
    (a: T, b: T) =>
      name(a) === "Övriga" ? 1 : name(b) === "Övriga" ? -1 : b.count - a.count;
  return [...map]
    .map(([lan, kommuner]) => {
      const ks: KommunNode[] = [...kommuner]
        .map(([kommun, orter]) => {
          const list = [...orter]
            .map(([name, streets]) => {
              // Streets A to Ö (Swedish order), "Utan adress" last.
              const s = streets.list().sort((a, b) => Number(a.name === NO_STREET) - Number(b.name === NO_STREET) || a.name.localeCompare(b.name, "sv"));
              return {
                name,
                count: s.reduce((a, x) => a + x.count, 0),
                streets: s,
              };
            })
            .sort(byCount);
          return {
            kommun,
            count: list.reduce((a, o) => a + o.count, 0),
            orter: list,
          };
        })
        .sort(lastIsOther((k) => k.kommun));
      return { lan, count: ks.reduce((a, k) => a + k.count, 0), kommuner: ks };
    })
    .sort(lastIsOther((l) => l.lan));
}
