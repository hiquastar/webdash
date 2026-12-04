// @map The Resa (travel fee) zones: where a customer lives decides which Resa row of the Prislista is added.
// Used by the public site (Ja or Nej, and the fee in the price) and by Ny bokning in the dashboard.
// Tested in tests/travel.test.mjs. The prices themselves are in the Prislista (Resa tab: Zon 1, Zon 2, Zon 3).

import type { Place } from "@/lib/postnummer";

// 0: no fee (in Helsingborg itself). 1 to 3: the n-th Resa row.
export type Zone = 0 | 1 | 2 | 3;

const HOME_ORT = "Helsingborg";
// By kommun, about how far the drive is from Helsingborg. Every other kommun in Skåne is zone 3.
// The rest of Helsingborg kommun (Råå, Påarp, Ödåkra ...) is zone 1 too.
const ZONE_1 = ["Helsingborg", "Höganäs", "Bjuv", "Åstorp", "Ängelholm"];
const ZONE_2 = ["Landskrona", "Svalöv", "Klippan", "Båstad", "Örkelljunga", "Perstorp", "Kävlinge", "Lomma", "Lund", "Eslöv"];

// The zones in words, for the note under Resa in the Prislista (and the public price page): built from the lists
// above, so the note always says what travelZone() does.
export const ZONE_PLACES: { zone: string; places: string }[] = [
  { zone: "Ingen resa", places: "Helsingborg (staden)" },
  { zone: "Zon 1", places: `övriga Helsingborgs kommun (Råå, Påarp, Ödåkra ...), ${ZONE_1.slice(1).join(", ")}` },
  { zone: "Zon 2", places: ZONE_2.join(", ") },
  { zone: "Zon 3", places: "resten av Skåne (Malmö, Trelleborg, Ystad, Kristianstad ...)" },
  { zone: "Utanför Skåne", places: "vi kommer inte dit (hemsidan svarar Nej)" },
];

// The zone of a place, or null: outside Skåne, or a place we do not know (better to ask than to promise).
export function travelZone(place: Place | null): Zone | null {
  if (!place || place.lan !== "Skåne län") return null;
  if (place.ort === HOME_ORT) return 0;
  if (ZONE_1.includes(place.kommun)) return 1;
  return ZONE_2.includes(place.kommun) ? 2 : 3;
}
