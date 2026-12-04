// @map Month calendar on the Jobb page. Days are buttons (instant), the arrows load another month.

import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { CalendarDay } from "@/lib/jobs";

type Props = {
  title: string;
  lead: number;
  days: CalendarDay[];
  selected: number | null;
  onPick: (day: number) => void;
  prevHref: string;
  nextHref: string;
  todayHref: string;
  showToday: boolean; // only in other months: a small Idag link back to this month
};

const WEEKDAYS = ["M", "T", "O", "T", "F", "L", "S"];
const arrow = "flex size-10 items-center justify-center rounded-[10px] border border-edge-strong text-fg hover:bg-raised";

export default function MonthCalendar({ title, lead, days, selected, onPick, prevHref, nextHref, todayHref, showToday }: Props) {
  return (
    <section aria-label="Kalender" className="flex flex-col gap-3 rounded-2xl border border-edge bg-surface p-4">
      <div className="flex items-center gap-1.5">
        <Link href={prevHref} scroll={false} aria-label="Föregående månad" className={arrow}>
          <ChevronLeft size={18} aria-hidden />
        </Link>
        <h2 className="flex-1 text-center text-[17px] font-extrabold">{title}</h2>
        {/* Browsing another month: one tap back to today. In this month the switch above the list does that. */}
        {showToday && (
          <Link href={todayHref} scroll={false} className="press flex h-10 items-center rounded-[10px] border border-edge-strong px-3 font-bold text-accent hover:bg-raised">
            Idag
          </Link>
        )}
        <Link href={nextHref} scroll={false} aria-label="Nästa månad" className={arrow}>
          <ChevronRight size={18} aria-hidden />
        </Link>
      </div>

      <div aria-hidden className="grid grid-cols-7 text-center text-xs font-bold text-fg-subtle">
        {WEEKDAYS.map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: lead }, (_, i) => (
          <span key={`blank-${i}`} />
        ))}
        {days.map((d) => {
          const on = d.day === selected;
          return (
            <button
              key={d.key}
              type="button"
              onClick={() => onPick(d.day)}
              aria-pressed={on}
              aria-label={`${d.day}, ${d.jobs} jobb${d.late ? ", behöver åtgärdas" : ""}`}
              className={`flex h-11 flex-col items-center justify-center gap-1 rounded-[10px] font-bold ${
                on
                  ? "bg-accent text-on-accent"
                  : d.today
                    ? "text-accent ring-[1.5px] ring-accent ring-inset"
                    : d.past
                      ? "text-fg-muted hover:bg-raised"
                      : "text-fg hover:bg-raised"
              }`}
            >
              {d.day}
              <span aria-hidden className="flex h-[5px] gap-[3px]">
                {Array.from({ length: Math.min(d.jobs, 4) }, (_, i) => (
                  <span
                    key={i}
                    className={`size-[5px] rounded-full ${
                      on ? "bg-on-accent" : d.late ? "bg-[var(--dot-amber)]" : d.past ? "bg-[var(--dot-jade)]" : "bg-[var(--dot-sapphire)]"
                    }`}
                  />
                ))}
              </span>
            </button>
          );
        })}
      </div>

    </section>
  );
}
