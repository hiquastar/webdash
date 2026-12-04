"use client";
// @map The three tabs at the top of the Jobb page (Kalender, Åtgärda, Inkorg). Always as wide as their words: next to
// "Jobb" when row 1 has room, otherwise on a row of their own, centred, the same size however wide the window.
// The highlight slides the moment you tap, before the server has answered with the new page.

import { useState } from "react";
import Link from "next/link";
import Segmented from "@/components/dashboard/Segmented";

type Tab = { href: string; label: string; active: boolean; badge?: number };

export default function JobTabs({ tabs }: { tabs: Tab[] }) {
  const current = tabs.find((t) => t.active)?.href ?? "";
  // The tab you just tapped. Only trusted until the page changes, then the server's answer counts again.
  const [picked, setPicked] = useState<{ href: string; from: string } | null>(null);
  const chosen = picked && picked.from === current ? picked.href : current;

  return (
    <Segmented
      nav
      value={chosen}
      label="Visa"
      // The same look as the Choice switches (Ny bokning): a soft raised highlight, no border.
      // As wide as the words: the tabs share the header row with "Jobb", so equal halves got too narrow
      // ("Att åtgärda" broke in two and the highlight lost its place).
      className="relative mx-auto flex w-fit max-w-full gap-1 rounded-[14px] bg-raised p-1 @[36rem]/head:mx-0"
      pill="rounded-[10px] bg-surface shadow-[0_1px_3px_rgb(0_0_0/0.14)]"
    >
      {tabs.map((t) => {
        const on = t.href === chosen;
        return (
          <Link
            key={t.label}
            data-seg
            href={t.href}
            scroll={false}
            aria-current={on ? "page" : undefined}
            onClick={() => setPicked({ href: t.href, from: current })}
            // 36px plus the bar's 4px padding = 44px, the height of the search next to it, so "Jobb" stays
            // on the same line height as the titles on Översikt and Kunder.
            className={`press relative flex h-9 items-center justify-center gap-2 rounded-[10px] px-3 font-bold whitespace-nowrap @[22rem]/head:px-4 ${on ? "text-fg" : "text-fg-muted hover:text-fg"}`}
          >
            {t.label}
            {/* Bright orange like the "late" dots in the calendar, a white number. */}
            {!!t.badge && (
              <span className="flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-[var(--badge-amber)] px-1.5 font-num text-xs leading-none font-extrabold tabular-nums text-[var(--on-badge)]">
                {t.badge}
              </span>
            )}
          </Link>
        );
      })}
    </Segmented>
  );
}