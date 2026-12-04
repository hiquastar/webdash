"use client";
// @map The sun/moon button. Switches the dashboard between the light (graphite) and the dark look at once,
// and saves the choice in a cookie (setTheme), so it stays after reload and on other pages.

import { useSyncExternalStore, useTransition } from "react";
import { Moon, Sun } from "lucide-react";
import { setTheme } from "@/app/dashboard/installningar/actions";

// Is the dashboard dark right now? A picked look wins, otherwise the device decides.
function readDark() {
  const picked = document.querySelector<HTMLElement>(".app")?.dataset.theme;
  return picked ? picked === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
}

// Tell React when that answer can change: the device switches mode, or this button flips the look.
function subscribe(onChange: () => void) {
  const device = window.matchMedia("(prefers-color-scheme: dark)");
  device.addEventListener("change", onChange);
  window.addEventListener("theme-change", onChange);
  return () => {
    device.removeEventListener("change", onChange);
    window.removeEventListener("theme-change", onChange);
  };
}

// The look right now, and a function that switches it.
function useTheme() {
  // On the server we cannot know (null), in the browser we read the page.
  const dark = useSyncExternalStore(subscribe, readDark, () => null);
  const [, startTransition] = useTransition();

  function flip() {
    const next = dark ? "light" : "dark";
    // 1. Change the look right now, without waiting for the server.
    document.querySelector<HTMLElement>(".app")?.setAttribute("data-theme", next);
    window.dispatchEvent(new Event("theme-change"));
    // 2. Remember it (cookie). The server draws the next page in the same look.
    startTransition(() => setTheme(next));
  }
  return { dark, flip };
}

export default function ThemeToggle({ className = "" }: { className?: string }) {
  const { dark, flip } = useTheme();

  return (
    <button
      type="button"
      onClick={flip}
      aria-label={dark ? "Byt till ljust läge" : "Byt till mörkt läge"}
      title={dark ? "Ljust läge" : "Mörkt läge"}
      className={`press flex size-11 items-center justify-center rounded-[12px] ${className}`}
    >
      {dark ? <Sun size={20} strokeWidth={1.8} aria-hidden /> : <Moon size={20} strokeWidth={1.8} aria-hidden />}
    </button>
  );
}
