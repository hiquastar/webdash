"use client";
// @map Phone calendar on the Jobb page, like the iPhone Calendar app.
// Normally one week. Tap or pull the handle down: the whole month. Swipe sideways: next or previous week (or month).
// Days in another month load that month from the server.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useSwipe } from "@/components/dashboard/useSwipe";
import { PullHandle, usePullOpen } from "@/components/dashboard/PullOpen";
import { DAY, MONTHS, MONTHS_SHORT, isoWeek, type CalendarDay, type Month } from "@/lib/jobs";

type Props = {
  month: Month;
  days: CalendarDay[]; // this month, from calendar()
  lead: number; // empty cells before day 1 in the month grid
  selected: number | null; // chosen day in this month, null = whole month
  anchor: number; // which week to show when no day is chosen
  today: string; // "2026-10-17"
  todayHref: string;
  keep?: string; // more of the address to keep when going to another month ("&status=confirmed")
  onPick: (day: number) => void;
};

const WEEKDAYS = ["M", "T", "O", "T", "F", "L", "S"];
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const arrow = "flex size-9 items-center justify-center rounded-full text-fg-muted hover:bg-raised";

export default function WeekCalendar({ month, days, lead, selected, anchor, today, todayHref, keep = "", onPick }: Props) {
  const router = useRouter();
  // One week, or the whole month: the handle under the grid opens and closes it (PullOpen).
  const { open, box, handle } = usePullOpen();
  const base = Date.UTC(month.year, month.month, selected ?? anchor);
  const monday = base - ((new Date(base).getUTCDay() + 6) % 7) * DAY;

  // Go to any date: in this month it is instant, another month asks the server for that month.
  const goTo = (ms: number) => {
    const d = new Date(ms);
    if (d.getUTCFullYear() === month.year && d.getUTCMonth() === month.month) onPick(d.getUTCDate());
    else router.push(`/dashboard/jobb?m=${iso(ms).slice(0, 7)}&d=${d.getUTCDate()}${keep}`, { scroll: false });
  };
  const shiftMonth = (by: number) => {
    const first = new Date(Date.UTC(month.year, month.month + by, 1));
    const max = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
    return Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(selected ?? anchor, max));
  };
  const prev = () => goTo(open ? shiftMonth(-1) : base - 7 * DAY);
  const next = () => goTo(open ? shiftMonth(1) : base + 7 * DAY);
  const grid = useSwipe<HTMLDivElement>({ onPrev: prev, onNext: next });

  // The cells: 7 days, or the whole month.
  const cells: { key: string; day: number; info?: CalendarDay; ms: number }[] = open
    ? days.map((d) => ({ key: d.key, day: d.day, info: d, ms: Date.UTC(month.year, month.month, d.day) }))
    : Array.from({ length: 7 }, (_, i) => {
        const ms = monday + i * DAY;
        const d = new Date(ms);
        const inMonth = d.getUTCMonth() === month.month && d.getUTCFullYear() === month.year;
        return { key: iso(ms), day: d.getUTCDate(), info: inMonth ? days[d.getUTCDate() - 1] : undefined, ms };
      });

  const end = new Date(monday + 6 * DAY);
  const startD = new Date(monday);
  const title = open
    ? `${MONTHS[month.month][0].toUpperCase()}${MONTHS[month.month].slice(1)} ${month.year}`
    : `Vecka ${isoWeek(iso(base))} · ${startD.getUTCDate()}${startD.getUTCMonth() !== end.getUTCMonth() ? ` ${MONTHS_SHORT[startD.getUTCMonth()]}` : ""}–${end.getUTCDate()} ${MONTHS_SHORT[end.getUTCMonth()]}`;
  const thisMonth = today.slice(0, 7) === iso(Date.UTC(month.year, month.month, 1)).slice(0, 7);
  const onToday = selected !== null && iso(base) === today;

  return (
    <section aria-label="Kalender" className="flex flex-col gap-1.5 rounded-2xl border border-edge bg-surface px-2.5 pt-2.5">
      <div className="flex items-center gap-1">
        <button type="button" onClick={prev} aria-label={open ? "Föregående månad" : "Föregående vecka"} className={`press ${arrow}`}>
          <ChevronLeft size={18} aria-hidden />
        </button>
        <h2 className="flex-1 text-center text-[15px] font-extrabold">{title}</h2>
        {/* Only when you are somewhere else: one tap back to today. */}
        {!onToday &&
          (thisMonth ? (
            <button type="button" onClick={() => onPick(Number(today.slice(8)))} className="press h-8 rounded-full px-3 text-sm font-bold text-accent hover:bg-raised">
              Idag
            </button>
          ) : (
            <Link href={todayHref} scroll={false} className="press flex h-8 items-center rounded-full px-3 text-sm font-bold text-accent hover:bg-raised">
              Idag
            </Link>
          ))}
        <button type="button" onClick={next} aria-label={open ? "Nästa månad" : "Nästa vecka"} className={`press ${arrow}`}>
          <ChevronRight size={18} aria-hidden />
        </button>
      </div>

      <div aria-hidden className="grid grid-cols-7 text-center text-xs font-bold text-fg-subtle">
        {WEEKDAYS.map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>

      <div ref={box} className="overflow-hidden">
        {/* touch-pan-y: up and down scroll the page, sideways is our swipe. */}
        <div ref={grid} className="grid touch-pan-y grid-cols-7 gap-1 pb-0.5">
          {open && Array.from({ length: lead }, (_, i) => <span key={`b${i}`} />)}
          {cells.map((c) => {
            const on = selected !== null && c.info?.day === selected;
            const isToday = c.key === today;
            const outside = !c.info;
            return (
              <button
                key={c.key}
                type="button"
                onClick={() => goTo(c.ms)}
                aria-pressed={on}
                aria-label={`${c.day} ${MONTHS[new Date(c.ms).getUTCMonth()]}${c.info ? `, ${c.info.jobs} jobb` : ""}`}
                className={`flex h-12 flex-col items-center justify-center gap-1 rounded-xl text-base font-bold ${
                  on
                    ? "bg-accent text-on-accent"
                    : isToday
                      ? "text-accent ring-[1.5px] ring-accent ring-inset"
                      : outside
                        ? "text-fg-subtle"
                        : c.info?.past
                          ? "text-fg-muted hover:bg-raised"
                          : "text-fg hover:bg-raised"
                }`}
              >
                {c.day}
                <span aria-hidden className="flex h-[5px] gap-[3px]">
                  {Array.from({ length: Math.min(c.info?.jobs ?? 0, 3) }, (_, i) => (
                    <span
                      key={i}
                      className={`size-[5px] rounded-full ${
                        on ? "bg-on-accent" : c.info?.late ? "bg-[var(--dot-amber)]" : c.info?.past ? "bg-[var(--dot-jade)]" : "bg-[var(--dot-sapphire)]"
                      }`}
                    />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* The handle: tap, or pull down for the month and up for the week. */}
      <PullHandle open={open} label={open ? "Visa bara veckan" : "Visa hela månaden"} handle={handle} />
    </section>
  );
}
