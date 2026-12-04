// @map The kind of window a Prislista row is, and its small line icon, for the Beställ drawing
// (components/site/Bestall.tsx), so every row is drawn the same way. Icons are fixed markup for an svg with viewBox "0 0 40 40" (never text from the database).

export const GROUND = "Bottenvåning";
export const UPPER = "Ovanvåning";
export const UTERUM = "Uterum";
export const RAILING = "Glasräcke";
export const SOLAR = "Solpaneler";
export const GUTTER = "Hängrännor";
export const FASCIA = "Vindskivor";

export type Kind = "plain" | "grid" | "fix" | "big" | "gable";

// shortcut: the kind of window is read from the row's name (staff name rows freely in Inställningar); a name it
// does not know draws a plain window. Upgrade to a "kind" column on price_items if the drawing gets it wrong.
export function kindOf(i: { name: string }): Kind {
  const n = i.name.toLowerCase();
  if (n.includes("gavel")) return "gable";
  if (n.includes("spröjs")) return n.includes("fast") ? "fix" : "grid";
  return /stor|över 2/.test(n) ? "big" : "plain";
}

// Line icons, in the same ink as the elevation.
export const IC: Record<string, string> = {
  plain: '<rect x="11" y="6" width="18" height="28" rx="1" class="ln"/><path d="M8 34h24" class="ln"/>',
  grid: '<rect x="11" y="6" width="18" height="28" rx="1" class="ln"/><path d="M20 6v28M11 15.5h18M11 24.5h18" class="ln thin"/>',
  fix: '<rect x="11" y="6" width="18" height="28" rx="1" class="ln"/><path d="M17 6v28M23 6v28M11 20h18" class="ln thin"/>',
  big: '<rect x="4" y="9" width="32" height="25" rx="1" class="ln"/><path d="M20 9v25" class="ln thin"/>',
  gable: '<path d="M5 33 L20 8 L35 33 Z" class="ln"/><path d="M20 8v25" class="ln thin"/>',
  panel: '<path d="M4 33h32M4 12h32M4 12v21M14 12v21M26 12v21M36 12v21" class="ln"/>',
  rail: '<path d="M4 16h32" class="ln"/><rect x="6" y="18" width="12" height="15" class="ln thin"/><rect x="22" y="18" width="12" height="15" class="ln thin"/>',
  solar: '<path d="M6 32 L12 12 L34 12 L28 32 Z" class="ln"/><path d="M9 22h22M20 12l-3 20" class="ln thin"/>',
  // The roof edge, the gutter under it with leaves in it, and the downpipe.
  gutter: '<path d="M4 10h32" class="ln"/><path d="M6 14q0 8 8 8h12q8 0 8-8" class="ln"/><path d="M28 22v12" class="ln"/><path d="M12 17l3 2M18 18l3-1" class="ln thin"/>',
  // A gable: the barge boards as a double line along the roof, the wall below.
  fascia: '<path d="M3 24 L20 8 L37 24" class="ln"/><path d="M7 24 L20 12 L33 24" class="ln thin"/><path d="M9 24v10h22V24" class="ln thin"/>',
};

export const iconOf = (i: { section: string; name: string }) =>
  i.section === UTERUM ? "panel" : i.section === RAILING ? "rail" : i.section === SOLAR ? "solar"
    : i.section === GUTTER ? "gutter" : i.section === FASCIA ? "fascia" : kindOf(i);
