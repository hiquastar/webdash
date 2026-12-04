"use client";
// @map The look picker on Inställningar: follow the device, light or dark.
// Changes the page at once, then saves the choice in the cookie (setTheme), like the sun/moon button.

import { useState, useTransition } from "react";
import { MonitorSmartphone, Moon, Sun, type LucideIcon } from "lucide-react";
import Segmented from "@/components/dashboard/Segmented";
import { setTheme, type Theme } from "@/app/dashboard/installningar/actions";

// An icon each (the device, a sun, a moon); the word stays as the button's name for screen readers and on hover.
const CHOICES: [Theme, string, LucideIcon][] = [
  ["system", "Enheten", MonitorSmartphone],
  ["light", "Ljust", Sun],
  ["dark", "Mörkt", Moon],
];

export default function ThemePicker({ initial }: { initial: Theme }) {
  const [theme, setPicked] = useState<Theme>(initial);
  const [pending, startTransition] = useTransition();
  // The sun/moon on the rail saves the cookie too, and the page then comes back with a new initial: follow it.
  // Not while our own save is on its way: two quick picks would first bring back the older one for a moment.
  // Set while drawing (the React way to follow a prop), no effect needed.
  const [seen, setSeen] = useState(initial);
  if (initial !== seen && !pending) {
    setSeen(initial);
    setPicked(initial);
  }

  function pick(next: Theme) {
    setPicked(next);
    // 1. Change the look right now. No data-theme means "follow the device" (see app/dashboard/theme.css).
    const app = document.querySelector<HTMLElement>(".app");
    if (next === "system") app?.removeAttribute("data-theme");
    else app?.setAttribute("data-theme", next);
    window.dispatchEvent(new Event("theme-change")); // the sun/moon buttons follow
    // 2. Remember it, so the server draws the next page in the same look.
    startTransition(() => setTheme(next));
  }

  return (
    <Segmented
      value={theme}
      label="Utseende"
      pill="rounded-full bg-accent"
      className="relative flex gap-1 self-start rounded-full"
    >
      {CHOICES.map(([value, label, Icon]) => {
        const on = value === theme;
        return (
          <button
            key={value}
            data-seg
            type="button"
            aria-pressed={on}
            aria-label={label}
            title={label}
            onClick={() => pick(value)}
            className={`press relative flex size-11 items-center justify-center rounded-full border ${
              on ? "border-transparent text-on-accent" : "border-edge text-fg hover:bg-fg/5"
            }`}
          >
            <Icon size={19} strokeWidth={1.8} aria-hidden />
          </button>
        );
      })}
    </Segmented>
  );
}
