// @map An on/off switch. A real checkbox underneath (hidden), so a form can send it and keyboards and
// screen readers treat it as a switch. Used by the window picker (booking/WindowPicker: RUT-avdrag,
// Utan fönsterram, Resetillägg, Invändigt också) and Prislista on Inställningar (Visa).
// With words (children): a row with the words on the left. Without: only the switch, named by label.
// name: sent as value ("1" unless given) when on. Leave it out when a hidden field sends the value instead.

import type { ReactNode } from "react";

export default function Switch({
  name,
  value = "1",
  checked,
  onChange,
  hint,
  label,
  children,
}: {
  name?: string;
  value?: string;
  checked: boolean;
  onChange: (on: boolean) => void;
  hint?: string;
  label?: string; // read by screen readers when there are no words
  children?: ReactNode;
}) {
  return (
    <label className={`flex cursor-pointer items-center gap-3 ${children ? "min-h-14 justify-between py-2" : "min-h-11 shrink-0"}`}>
      {children && (
        <span className="min-w-0">
          {children}
          {hint && <span className="block text-xs text-fg-muted">{hint}</span>}
        </span>
      )}
      <input
        type="checkbox"
        role="switch"
        name={name}
        value={value}
        checked={checked}
        aria-label={children ? undefined : label}
        onChange={(e) => onChange(e.currentTarget.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden
        className="relative h-7 w-[46px] shrink-0 rounded-full bg-edge-strong transition-colors peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent after:absolute after:top-[3px] after:left-[3px] after:size-[22px] after:rounded-full after:bg-[var(--on-badge)] after:shadow-[0_1px_2px_rgb(0_0_0/0.3)] after:transition-transform peer-checked:after:translate-x-[18px] peer-checked:after:bg-on-accent motion-reduce:after:transition-none"
      />
    </label>
  );
}
