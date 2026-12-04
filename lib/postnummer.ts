// @map Every Swedish postcode -> postort (ort), kommun and län. Server only: the data file is about 270 kB,
// so the browser asks through the postcodeInfo() server action instead of downloading it.
// Data: GeoNames (geonames.org), licence CC BY 4.0. Rebuilt with scripts/gen_postnummer.py.

import data from "@/lib/data/postnummer.json";

type Data = {
  lan: string[];
  kommuner: [string, number][];
  orter: [string, number][];
  codes: Record<string, number>;
};
const d = data as unknown as Data; // JSON has no tuple types, we know the shape (see the generator script)

export type Place = { ort: string; kommun: string; lan: string };

const place = (ortIndex: number): Place => {
  const [ort, k] = d.orter[ortIndex];
  const [kommun, l] = d.kommuner[k];
  return { ort, kommun, lan: d.lan[l] };
};

// "252 70" -> { ort: "Råå", kommun: "Helsingborg", lan: "Skåne län" }, or null if the postcode is unknown.
export function lookupPostcode(
  postalCode: string | null | undefined,
): Place | null {
  const i = d.codes[(postalCode ?? "").replace(/\s/g, "")];
  return i === undefined ? null : place(i);
}

// A typed ort without a known postcode: "Råå" -> its kommun and län. A name that exists in two kommuner gets
// the one with the most postcodes ("Munka-Ljungby": Ängelholm with 10, not Laholm with 1). A tie ("Hasslarp",
// 1 in Helsingborg and 1 in Ängelholm) gives nothing: missing is better than wrong.
const codesPerOrt = new Array<number>(d.orter.length).fill(0);
for (const i of Object.values(d.codes)) codesPerOrt[i]++;
const byName = new Map<string, { p: Place | null; codes: number }>();
for (let i = 0; i < d.orter.length; i++) {
  const p = place(i);
  const key = p.ort.toLowerCase();
  const best = byName.get(key);
  if (!best || best.codes < codesPerOrt[i]) byName.set(key, { p, codes: codesPerOrt[i] });
  else if (best.codes === codesPerOrt[i]) byName.set(key, { p: null, codes: best.codes }); // a tie: unknown
}
export function lookupOrt(ort: string | null | undefined): Place | null {
  return byName.get((ort ?? "").trim().toLowerCase())?.p ?? null;
}
