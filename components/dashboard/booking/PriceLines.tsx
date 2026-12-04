// @map The price, line by line, so it can be checked: each kind of window with its amount, Övrigt (the rows of
// the Övrigt tab: amounts added, a rabatt taken off), utan fönsterram, RUT, and Att betala. One look everywhere: Ny bokning and the abonnemang form (WindowPicker) and a booked job (JobSheet).

import { kr, FIXED_TABS, OTHER, TRAVEL, percentOf, rutPercentsOf, typedRabatt, type Line } from "@/lib/pricing";

type Props = {
  lines: Line[];
  frameless?: boolean;
  discount?: number | null; // the utan fönsterram amount, when known (a saved job keeps only the price)
  rut: number | null; // the RUT amount; null: the customer gets no RUT
  total: number; // Att betala
  per?: string; // "besök": the total is per visit (an abonnemang)
  rabatt?: number; // the rabatt really taken off (quote().rabatt), to warn when the typed one is bigger
};

export default function PriceLines({ lines, frameless = false, discount = null, rut, total, per, rabatt }: Props) {
  const counted = lines.some((l) => !FIXED_TABS.includes(l.section));
  // "Avdrag 50 %" when every kind has the same share, else "Avdrag 50/30 %" (the share only, no RUT or ROT name).
  const deductions = `Avdrag ${rutPercentsOf(lines).join("/") || "50"} %`;
  return (
    <dl aria-live="polite" className="flex flex-col gap-1 tabular-nums">
      {lines.map((l) => (
        <Row
          key={`${l.section}-${l.item}`}
          term={
            l.section === TRAVEL
              ? l.name
              : l.section === OTHER
                ? // Övrigt: its name, and its deduction share (they differ per row).
                  `${l.name}${l.discount ? "" : l.rut ? ` (${percentOf(l.rutPercent)} %)` : " (utan avdrag)"}`
                : `${l.qty} ${l.name.toLowerCase()}${l.inside ? ", invändigt" : ""}${l.rut ? "" : " (utan avdrag)"}`
          }
          value={l.section === OTHER ? `${l.discount ? "−" : "+"}${kr.format(l.unit)}` : kr.format(l.unit * l.qty)}
        />
      ))}
      {frameless && <Row muted term="Utan fönsterram (−20 %)" value={discount ? `−${kr.format(discount)}` : ""} />}
      {counted && (rut === null ? <Row muted term="Utan avdrag" value="" /> : rut > 0 && <Row muted term={deductions} value={`−${kr.format(rut)}`} />)}
      {/* A rabatt is taken off the labour with RUT only: more than that cannot be saved. */}
      {rabatt !== undefined && typedRabatt(lines) > rabatt && (
        <p role="alert" className="text-sm text-warn">
          Rabatten kan vara högst {kr.format(rabatt)} (arbetet med RUT). Sänk den för att kunna spara.
        </p>
      )}
      <div className={`flex justify-between gap-3 text-[17px] font-bold ${lines.length ? "mt-1 border-t border-edge pt-2" : ""}`}>
        <dt>Att betala</dt>
        <dd className="font-num">
          {kr.format(total)}
          {per && <span className="text-sm font-normal text-fg-muted"> / {per}</span>}
        </dd>
      </div>
    </dl>
  );
}

function Row({ term, value, muted = false }: { term: string; value: string; muted?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${muted ? "text-fg-muted" : ""}`}>
      <dt className="min-w-0">{term}</dt>
      <dd className={`shrink-0 font-num ${muted ? "" : "text-fg-muted"}`}>{value}</dd>
    </div>
  );
}
