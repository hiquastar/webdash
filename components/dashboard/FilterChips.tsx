"use client";
// @map The row of filter chips with a count in each (Kunder: customer groups, Jobb: job status).
// One component, so both pages always look and behave the same. Too many chips for a phone: the row scrolls sideways.

import Segmented from "@/components/dashboard/Segmented";

type Chip = { value: string; label: string; count: number; dot?: string }; // dot: a color class, e.g. "bg-success"

// wrap: every chip stays in view on more lines instead of scrolling (Prislista: no tab may be missed).
type Props = { label: string; value: string; chips: Chip[]; onPick: (value: string) => void; wrap?: boolean };

export default function FilterChips({ label, value, chips, onPick, wrap = false }: Props) {
  return (
    <Segmented
      // The counts are in the key too: a new count changes the chip widths, so the pill must measure again.
      value={`${value}|${chips.map((c) => c.count).join()}`}
      label={label}
      pill="rounded-full bg-accent"
      className={`relative flex min-w-0 gap-1 ${wrap ? "flex-wrap" : "overflow-x-auto rounded-full [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"}`}
    >
      {chips.map((c) => {
        const on = c.value === value;
        return (
          <button
            key={c.value}
            data-seg
            type="button"
            aria-pressed={on}
            onClick={(e) => {
              onPick(c.value);
              // A chip half hidden at the edge of the row slides fully into view.
              e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
            }}
            className={`press relative flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 ${
              on ? "border-transparent text-on-accent" : "border-edge text-fg hover:bg-fg/5"
            }`}
          >
            {/* On the chosen chip a light ring keeps a dark dot visible on the accent color. */}
            {c.dot && <span aria-hidden className={`size-2 shrink-0 rounded-full ${c.dot} ${on ? "ring-[1.5px] ring-on-accent" : ""}`} />}
            {c.label}
            <span className={`text-sm tabular-nums ${on ? "text-on-accent/70" : "text-fg-subtle"}`}>{c.count}</span>
          </button>
        );
      })}
    </Segmented>
  );
}
