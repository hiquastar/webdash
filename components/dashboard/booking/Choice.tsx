"use client";
// @map Two to four choices side by side with one highlight that slides (Segmented): Abonnemang or Engång,
// Befintlig or Ny kund, the plan, Helår or Säsong. Used in Ny bokning (AddBookingForm) and TermsPicker.

import Segmented from "@/components/dashboard/Segmented";

type Option<T extends string> = { value: T; text: string; hint?: string };
// Whole class names, so Tailwind finds them: one column per choice (2, 3 or 4).
const COLS: Record<number, string> = { 2: "grid-cols-2", 3: "grid-cols-3", 4: "grid-cols-4" };

export default function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
  small = false,
  fit = false,
}: {
  label: string; // read by screen readers
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
  small?: boolean; // a size smaller, for a choice under another one
  fit?: boolean; // one line, each button as wide as its word ("Utan RUT" wider than "50 %"), any number of choices
}) {
  return (
    <Segmented
      label={label}
      value={value}
      pill="rounded-[10px] bg-surface shadow-[0_1px_3px_rgb(0_0_0/0.14)]"
      className={`relative grid gap-1 rounded-[14px] bg-raised p-1 ${fit ? "grid-flow-col auto-cols-auto" : (COLS[options.length] ?? "grid-cols-2")}`}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            data-seg
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            // relative: above the sliding highlight
            // justify-center and nowrap: every word stays on one line, in the middle, so the buttons keep one height.
            className={`press relative flex flex-col items-center justify-center rounded-[10px] font-bold whitespace-nowrap ${small ? "px-1 py-2 text-[13px]" : "px-1.5 py-2.5"} ${on ? "text-fg" : "text-fg-muted"}`}
          >
            {o.text}
            {o.hint && <span className="text-[11px] font-medium text-fg-muted">{o.hint}</span>}
          </button>
        );
      })}
    </Segmented>
  );
}
