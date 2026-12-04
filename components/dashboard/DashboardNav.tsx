"use client";
// @map Main menu: on PC a dark icon rail inside a grey frame, on phones a floating tab bar with a big + button.
// The chosen item lights up the moment you tap, before the new page has loaded.

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NewBookingButton } from "@/components/dashboard/NewBookingProvider";
import Segmented from "@/components/dashboard/Segmented";
import ThemeToggle from "@/components/dashboard/ThemeToggle";
import { company } from "@/lib/company";
import {
  CalendarDays,
  LayoutGrid,
  Plus,
  Settings,
  Users,
  type LucideIcon,
} from "lucide-react";

type Item = { href: string; label: string; icon: LucideIcon };

const items: Item[] = [
  { href: "/dashboard", label: "Översikt", icon: LayoutGrid },
  { href: "/dashboard/jobb", label: "Jobb", icon: CalendarDays },
  { href: "/dashboard/kunder", label: "Kunder", icon: Users },
  { href: "/dashboard/installningar", label: "Inställningar", icon: Settings },
];

export default function DashboardNav() {
  const pathname = usePathname();
  // The item you just tapped. Only trusted until the address changes, then the real page counts again.
  const [picked, setPicked] = useState<{ href: string; from: string } | null>(
    null,
  );
  // A new page (the tap arrived, or Back went to an older one): forget the tap, or after Back the old tap would
  // light up again on the page it was made from. Set while drawing, no effect needed.
  const [seenPath, setSeenPath] = useState(pathname);
  if (pathname !== seenPath) {
    setSeenPath(pathname);
    setPicked(null);
  }
  const pick = (href: string) => setPicked({ href, from: pathname });

  // "/dashboard" must match exactly, the others also match their sub pages.
  const isActive = (href: string) => {
    if (picked && picked.from === pathname) return href === picked.href;
    return href === "/dashboard"
      ? pathname === href
      : pathname.startsWith(href);
  };

  return (
    <>
      {/* PC: a grey frame on the left. Inside it the dark rail, the light/dark button and the year
          written upwards. Inställningar sits in its own small box at the bottom, like the design.
          One highlight slides up and down between the rail icons. */}
      <div className="sticky top-3 z-20 hidden h-[calc(100dvh-1.5rem)] w-[84px] shrink-0 flex-col gap-3 md:flex">
        <div className="flex flex-1 flex-col items-center gap-4 rounded-[26px] bg-[var(--frame)] p-2.5 shadow-[var(--lift)]">
          <Segmented
            nav
            value={items.find((i) => isActive(i.href))?.href ?? ""}
            label="Huvudmeny"
            pill="rounded-[12px] bg-[var(--rail-pill)] shadow-[inset_0_1px_0_rgb(255_255_255/0.08)]"
            className="relative flex w-16 flex-col items-center gap-2 rounded-[18px] border border-white/5 bg-[var(--rail)] py-3 text-[var(--rail-fg)] shadow-[0_16px_30px_-14px_rgb(0_0_0/0.6)]"
          >
            <Link
              href="/dashboard"
              aria-label="Webdash, till översikten"
              onClick={() => pick("/dashboard")}
              className="relative flex size-10 items-center justify-center"
            >
              <RailMark />
            </Link>
            <span aria-hidden className="mb-1 h-px w-7 bg-white/10" />
            {items.slice(0, -1).map(({ href, label, icon: Icon }) => (
              <RailLink key={href} href={href} label={label} active={isActive(href)} onPick={pick}>
                <Icon size={20} strokeWidth={1.8} aria-hidden />
              </RailLink>
            ))}
            <NewBookingButton
              label="Ny bokning"
              className="press relative flex size-11 items-center justify-center rounded-[12px] text-[var(--rail-muted)] hover:text-[var(--rail-fg)]"
            >
              <Plus size={20} strokeWidth={1.8} aria-hidden />
            </NewBookingButton>
          </Segmented>
          <span aria-hidden className="h-px w-6 bg-fg/10" />
          <ThemeToggle className="text-fg-muted hover:bg-fg/5 hover:text-fg" />
          {/* The company's name, read upwards at the foot of the rail (the same name as on the public site). */}
          <span
            aria-hidden
            className="mt-auto mb-6 rotate-180 text-sm font-semibold tracking-[0.2em] whitespace-nowrap text-fg-subtle [writing-mode:vertical-rl]"
          >
            {company.name}
          </span>
        </div>
        {/* The gear in its own box: goes straight to Inställningar (look, account, Logga ut).
            The box hugs the button with the same 14px on every side (padding, not a fixed height), and its corner is
            the button's 16px plus that 14px, so the two curves run side by side (even in any case). */}
        <div className="flex items-center justify-center self-center rounded-[30px] bg-[var(--frame)] p-3.5 shadow-[var(--lift)]">
          <Link
            href="/dashboard/installningar"
            prefetch
            title="Inställningar"
            aria-label="Inställningar"
            aria-current={isActive("/dashboard/installningar") ? "page" : undefined}
            onClick={() => pick("/dashboard/installningar")}
            className={`press flex size-14 items-center justify-center rounded-2xl bg-[var(--rail)] text-[var(--rail-fg)] shadow-[0_10px_20px_-10px_rgb(0_0_0/0.6)] ${
              isActive("/dashboard/installningar") ? "ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--frame)]" : ""
            }`}
          >
            <Settings size={22} strokeWidth={1.8} aria-hidden />
          </Link>
        </div>
      </div>

      {/* Phone: a floating bar at the bottom, inside thumb reach.
          The same sliding highlight as the status chips, here as a soft light block behind the chosen icon. */}
      <Segmented
        nav
        value={items.find((i) => isActive(i.href))?.href ?? ""}
        label="Meny"
        pill="rounded-full bg-[var(--rail-pill)] shadow-[inset_0_1px_0_rgb(255_255_255/0.08)]"
        className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 grid grid-cols-5 items-center rounded-full bg-[var(--rail)]/90 p-1.5 text-[var(--rail-fg)] shadow-[0_10px_30px_-6px_rgb(0_0_0/0.45)] backdrop-blur-xl md:hidden"
      >
        {items.slice(0, 2).map((item) => (
          <TabLink
            key={item.href}
            item={item}
            active={isActive(item.href)}
            onPick={pick}
          />
        ))}
        <NewBookingButton
          label="Ny bokning"
          className="press flex size-12 items-center justify-center justify-self-center rounded-full bg-[var(--hl)] text-[var(--on-hl)]"
        >
          <Plus size={24} strokeWidth={2.6} aria-hidden />
        </NewBookingButton>
        {/* Kunder and Inställningar: every tab goes straight to its page. */}
        {items.slice(2).map((item) => (
          <TabLink key={item.href} item={item} active={isActive(item.href)} onPick={pick} />
        ))}
      </Segmented>
    </>
  );
}

function TabLink({
  item,
  active,
  onPick,
}: {
  item: Item;
  active: boolean;
  onPick: (href: string) => void;
}) {
  const Icon = item.icon;
  // Icons only, like the iOS floating bars. The name is still read out by screen readers and shown on long press.
  return (
    <Link
      data-seg
      href={item.href}
      // Load the whole page in the background while the bar is on screen, so a tap shows it at once.
      prefetch
      aria-label={item.label}
      title={item.label}
      aria-current={active ? "page" : undefined}
      onClick={() => onPick(item.href)}
      className={`press relative flex h-12 items-center justify-center rounded-full ${active ? "text-[var(--rail-fg)]" : "text-[var(--rail-muted)]"}`}
    >
      {/* The icon of the chosen item grows a little, with the same spring as the highlight. */}
      <Icon
        size={24}
        strokeWidth={active ? 2.3 : 1.9}
        aria-hidden
        className={`transition-transform duration-500 [transition-timing-function:var(--spring)] motion-reduce:transition-none ${
          active ? "scale-110" : ""
        }`}
      />
    </Link>
  );
}

// The rail's mark: a window, with its bars, soft light on the glass, and one
// spark in the theme highlight (--hl: orange light, frost dark). One line color and one accent, so it reads as a
// monogram, not a picture (the drawn squeegee looked cheap). Drawn inline in the rail's text color
// (currentColor), so it stays sharp at 28px and follows the light/dark look.
const SPARK = "M84 4Q84 14 94 14Q84 14 84 24Q84 14 74 14Q84 14 84 4Z";
function RailMark() {
  return (
    <svg viewBox="0 0 100 100" width={28} height={28} aria-hidden>
      <defs>
        {/* Glass: brighter top left where the light falls, darker in the middle, a little light again bottom right. */}
        <linearGradient id="rail-mark-glass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="currentColor" stopOpacity={0.38} />
          <stop offset="0.55" stopColor="currentColor" stopOpacity={0.08} />
          <stop offset="1" stopColor="currentColor" stopOpacity={0.22} />
        </linearGradient>
      </defs>
      <g stroke="currentColor" strokeLinejoin="round">
        <path d="M18 22H78V82H18Z" fill="url(#rail-mark-glass)" strokeWidth={5} />
        <path d="M48 22V82M18 52H78" strokeWidth={3} />
      </g>
      <path d={SPARK} style={{ fill: "var(--hl)" }} />
    </svg>
  );
}

// One icon in the PC rail.
function RailLink({
  href,
  label,
  active,
  onPick,
  children,
}: {
  href: string;
  label: string;
  active: boolean;
  onPick: (href: string) => void;
  children: ReactNode;
}) {
  return (
    <Link
      data-seg
      href={href}
      // Load the whole page in the background while the rail is on screen, so a click shows it at once.
      prefetch
      title={label}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      onClick={() => onPick(href)}
      className={`press relative flex size-11 items-center justify-center rounded-[12px] ${
        active ? "text-[var(--rail-fg)]" : "text-[var(--rail-muted)] hover:text-[var(--rail-fg)]"
      }`}
    >
      {children}
    </Link>
  );
}
