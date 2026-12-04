"use client";
// @map The window picker: one card per part of the house (folds open, shows "10 st · 1 400 kr"), how many of
// each kind (− and + in one box), inside too, Övrigt (the rows of the Övrigt tab, an amount each), then the switches
// RUT-avdrag, Utan fönsterram and Resetillägg, and the live price.
// Used in Ny bokning (AddBookingForm), Ändra jobbet (JobSheet) and the abonnemang form (KundDetail).
// It sends hidden fields (win_<id>, amount_<id>, inside, frameless, rut, travel) that the server reads again
// with readPicked (lib/pricing.ts).

import { useState } from "react";
import { ChevronRight, Minus, Plus } from "lucide-react";
import { OTHER, kr, percentOf, quote, tabsOf, travelRows, type Picked, type PriceItem, type Section } from "@/lib/pricing";
import Choice from "@/components/dashboard/booking/Choice";
import PriceLines from "@/components/dashboard/booking/PriceLines";
import Switch from "@/components/dashboard/Switch";

const step =
  "press flex size-10 items-center justify-center rounded-[10px] text-fg hover:bg-raised disabled:opacity-40";
const part = "group rounded-[14px] border border-edge bg-surface";
const head =
  "flex min-h-12 cursor-pointer list-none items-center gap-2.5 px-3.5 [&::-webkit-details-marker]:hidden";
const small = "block text-xs text-fg-muted";

// travelNote: what to say when only the travel fee is ticked (a job needs windows, the fee alone is refused).
// price: show the price under the picker (false: the form shows it elsewhere, like the Ny bokning summary
// or the Att betala bar in Ändra jobbet).
type Props = {
  items: PriceItem[];
  value: Picked;
  onChange: (next: Picked) => void;
  travelNote?: string;
  price?: boolean;
};

// The small line under an Övrigt row: what it does to the price (set per row in Inställningar).
const otherHint = (i: PriceItem) =>
  i.discount
    ? "Rabatt, dras före RUT"
    : i.rut
      ? `Avdrag ${percentOf(i.rut_percent)} %`
      : "Utan avdrag";

export default function WindowPicker({
  items,
  value,
  onChange,
  travelNote = "Välj fönster för att räkna in resetillägget.",
  price = true,
}: Props) {
  // The travel fee is a choice of zone below (lib/travel.ts), not a part of the house.
  // The tabs in the Prislista order (the rows come sorted by tab, then by row).
  const groups = tabsOf(items)
    .map((section) => ({
      section,
      items: items.filter((i) => i.section === section),
    }))
    .filter((g) => g.items.length);
  const zones = travelRows(items);
  const q = quote(items, value);
  // What one part holds: how many, and what they cost (inside included).
  const count = (section: Section) =>
    items
      .filter((i) => i.section === section)
      .reduce((sum, i) => sum + (value.qty[i.id] ?? 0), 0);
  const cost = (section: Section) =>
    q.lines
      .filter((l) => l.section === section)
      .reduce((sum, l) => sum + l.unit * l.qty, 0);
  // Open at first: only the parts that already have windows (a job or abonnemang being changed).
  // A new booking starts with every part folded. Read once: after that the user opens and closes them.
  const [firstOpen] = useState(
    () =>
      new Set(groups.filter((g) => count(g.section) > 0).map((g) => g.section)),
  );
  // Övrigt: the rows of that tab, an amount in kronor each. What they add, and what they take off.
  const others = items.filter((i) => i.section === OTHER);
  const typed = q.lines.filter((l) => l.section === OTHER);
  const otherSum = typed
    .filter((l) => !l.discount)
    .reduce((s, l) => s + l.unit, 0);
  const otherCut = typed
    .filter((l) => l.discount)
    .reduce((s, l) => s + l.unit, 0);
  const [otherOpen] = useState(() => typed.length > 0);

  const setQty = (id: number, n: number) =>
    onChange({
      ...value,
      qty: { ...value.qty, [id]: Math.max(0, Math.min(999, n)) },
    });
  const setInside = (section: Section, on: boolean) =>
    onChange({
      ...value,
      inside: on
        ? [...value.inside, section]
        : value.inside.filter((s) => s !== section),
    });

  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="mb-2 text-xs font-semibold tracking-[0.06em] text-fg-subtle uppercase">
        Fönster
      </legend>
      {groups.map((g) => {
        const n = count(g.section);
        return (
          <details
            key={g.section}
            open={firstOpen.has(g.section)}
            className={part}
          >
            <summary className={head}>
              <ChevronRight
                size={18}
                aria-hidden
                className="shrink-0 transition-transform group-open:rotate-90 motion-reduce:transition-none"
              />
              <span className="flex-1 font-bold">{g.section}</span>
              <span
                className={`text-sm tabular-nums ${n ? "font-semibold text-fg" : "text-fg-muted"}`}
              >
                {n ? `${n} st · ${kr.format(cost(g.section))}` : "–"}
              </span>
            </summary>
            <ul className="flex flex-col gap-2.5 px-3.5 pb-3">
              {g.items.map((i) => {
                const qty = value.qty[i.id] ?? 0;
                return (
                  <li
                    key={i.id}
                    className="flex items-center justify-between gap-3"
                  >
                    <span className="min-w-0">
                      {i.name}
                      <span className={small}>
                        {i.price_out} kr
                        {i.price_in !== null && ` · invändigt +${i.price_in}`}
                        {i.rut ? ` · avdrag ${percentOf(i.rut_percent)} %` : " · utan avdrag"}
                      </span>
                    </span>
                    {/* − count + in one box */}
                    <span className="flex shrink-0 items-center gap-0.5 rounded-xl border border-edge-strong p-0.5">
                      <button
                        type="button"
                        aria-label={`Färre ${i.name}`}
                        disabled={!qty}
                        onClick={() => setQty(i.id, qty - 1)}
                        className={step}
                      >
                        <Minus size={18} aria-hidden />
                      </button>
                      <output
                        aria-label={i.name}
                        className={`w-7 text-center font-num text-base font-semibold tabular-nums ${qty ? "" : "text-fg-subtle"}`}
                      >
                        {qty}
                      </output>
                      <button
                        type="button"
                        aria-label={`Fler ${i.name}`}
                        onClick={() => setQty(i.id, qty + 1)}
                        className={step}
                      >
                        <Plus size={18} aria-hidden />
                      </button>
                    </span>
                    {qty > 0 && (
                      <input type="hidden" name={`win_${i.id}`} value={qty} />
                    )}
                  </li>
                );
              })}
              {g.items.some((i) => i.price_in !== null) && (
                <li className="border-t border-edge pt-1">
                  <Switch
                    name="inside"
                    value={g.section}
                    checked={value.inside.includes(g.section)}
                    onChange={(on) => setInside(g.section, on)}
                    hint={g.section}
                  >
                    Invändigt också
                  </Switch>
                </li>
              )}
            </ul>
          </details>
        );
      })}

      {/* Övrigt: amounts typed for this job (extra work, material, a rabatt ...). A card like the parts, under them. */}
      {others.length > 0 && (
        <details open={otherOpen} className={part}>
          <summary className={head}>
            <ChevronRight
              size={18}
              aria-hidden
              className="shrink-0 transition-transform group-open:rotate-90 motion-reduce:transition-none"
            />
            <span className="flex-1 font-bold">Övrigt</span>
            <span
              className={`text-sm tabular-nums ${otherSum || otherCut ? "font-semibold text-fg" : "text-fg-muted"}`}
            >
              {[
                otherSum ? `+${kr.format(otherSum)}` : "",
                otherCut ? `−${kr.format(otherCut)}` : "",
              ]
                .filter(Boolean)
                .join(" · ") || "–"}
            </span>
          </summary>
          <ul className="flex flex-col gap-2.5 px-3.5 pb-3">
            {others.map((o) => (
              <li key={o.id}>
                <label className="flex items-center justify-between gap-3">
                  <span className="min-w-0">
                    {o.name}
                    <span className={small}>{otherHint(o)}</span>
                  </span>
                  <span className="flex items-center gap-2">
                    <input
                      name={`amount_${o.id}`}
                      inputMode="numeric"
                      autoComplete="off"
                      placeholder="0"
                      value={value.amounts[o.id] || ""}
                      onChange={(e) => {
                        const n = Number(
                          e.currentTarget.value.replace(/\D/g, "").slice(0, 6),
                        );
                        onChange({
                          ...value,
                          amounts: {
                            ...value.amounts,
                            [o.id]: Math.min(n, 100_000),
                          },
                        });
                      }}
                      className="h-11 w-24 rounded-xl border border-edge-strong bg-canvas px-3 text-right font-num text-base tabular-nums"
                    />
                    <span className="text-sm text-fg-muted">kr</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </details>
      )}

      {/* The choices for the whole job, as switches in one card. */}
      <div className="flex flex-col divide-y divide-edge rounded-[14px] border border-edge bg-surface px-3.5 py-1">
        {/* Companies and people who used up their RUT for the year pay the whole price. */}
        <Switch
          name="rut"
          checked={value.rut}
          onChange={(rut) => onChange({ ...value, rut })}
          hint="Kunden har rätt till det"
        >
          RUT-avdrag
        </Switch>
        <Switch
          name="frameless"
          checked={value.frameless}
          onChange={(frameless) => onChange({ ...value, frameless })}
          hint="−20 % på fönstren"
        >
          Utan fönsterram
        </Switch>
      </div>
      {zones.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">Resetillägg</span>
          <input type="hidden" name="travel" value={value.travel ?? ""} />
          <Choice
            small
            fit
            label="Resetillägg"
            options={[{ value: "", text: "Ingen" }, ...zones.map((z) => ({ value: String(z.id), text: z.name, hint: `+${kr.format(z.price_out)}` }))]}
            value={String(value.travel ?? "")}
            onChange={(id) => onChange({ ...value, travel: id ? Number(id) : null })}
          />
        </div>
      )}

      {/* The price, worked out again on the server when the form is sent. */}
      {!price ? null : q.hasWindows ? (
        // Line by line, so the price can be checked (the same look as a booked job).
        <div className="mt-1 rounded-xl bg-raised px-4 py-3">
          <PriceLines
            lines={q.lines}
            frameless={value.frameless}
            discount={q.discount}
            rut={value.rut ? q.rut : null}
            total={q.toPay}
            rabatt={q.rabatt}
          />
        </div>
      ) : (
        value.travel !== null && <p className="text-sm text-fg-muted">{travelNote}</p>
      )}
    </fieldset>
  );
}
