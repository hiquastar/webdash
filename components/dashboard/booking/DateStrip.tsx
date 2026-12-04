"use client";
// @map Pick a day: swipe the row of the next four weeks, or open the month calendar with the button at the top.

import { useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { addDays, weekday } from "@/lib/when";
import { MONTHS } from "@/lib/jobs";

const NAMES = ["sön", "mån", "tis", "ons", "tor", "fre", "lör"];
const COUNT = 28; // four weeks in the row

type Props = { today: string; value: string; onChange: (day: string) => void; label?: string };

export default function DateStrip({ today, value, onChange, label = "Datum" }: Props) {
  const days = Array.from({ length: COUNT }, (_, i) => addDays(today, i));
  // A day picked in the calendar that is further away than four weeks gets its own chip first in the row.
  const row = days.includes(value) ? days : [value, ...days];
  const [calendar, setCalendar] = useState(false);
  const rowRef = useRef<HTMLDivElement>(null);

  // Keep the chosen day in view, also when it was picked in the calendar. Only the row moves, sideways:
  // scrollIntoView also scrolled the panel around it, so Ny bokning opened halfway down at the dates.
  useEffect(() => {
    const row = rowRef.current;
    const chip = row?.querySelector<HTMLElement>('[aria-checked="true"]');
    if (!row || !chip) return;
    const left = chip.getBoundingClientRect().left - row.getBoundingClientRect().left + row.scrollLeft;
    row.scrollTo({ left: left - (row.clientWidth - chip.offsetWidth) / 2, behavior: "smooth" });
  }, [value, calendar]); // calendar: the row comes back when the calendar closes, at the start again

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-semibold text-fg-muted">{label}</span>
        <button
          type="button"
          onClick={() => setCalendar((c) => !c)}
          aria-expanded={calendar}
          className={`flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm font-bold ${
            calendar ? "border-accent bg-accent text-on-accent" : "border-edge-strong text-accent"
          }`}
        >
          <CalendarDays size={16} aria-hidden />
          Kalender
        </button>
      </div>

      {calendar ? (
        <MonthGrid
          today={today}
          value={value}
          onPick={(day) => {
            onChange(day);
            setCalendar(false);
          }}
        />
      ) : (
        <div ref={rowRef} role="radiogroup" aria-label={label} className="flex snap-x snap-mandatory gap-2 overflow-x-auto overscroll-x-contain pb-1 [scrollbar-width:none]">
          {row.map((day) => {
            const on = day === value;
            const sunday = weekday(day) === 0;
            return (
              <button
                key={day}
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={`${NAMES[weekday(day)]} ${Number(day.slice(8))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`}
                onClick={() => onChange(day)}
                className={`flex h-[68px] w-[58px] shrink-0 snap-start flex-col items-center justify-center gap-0.5 rounded-xl border ${
                  on ? "border-accent bg-accent text-on-accent" : sunday ? "border-edge text-fg-subtle" : "border-edge-strong bg-canvas"
                }`}
              >
                <span className="text-xs font-semibold uppercase tracking-wide">{day === today ? "idag" : NAMES[weekday(day)]}</span>
                <span className="text-xl font-extrabold">{Number(day.slice(8))}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// The month calendar: same look as on the Jobb page. Days before today cannot be picked.
function MonthGrid({ today, value, onPick }: { today: string; value: string; onPick: (day: string) => void }) {
  const [shown, setShown] = useState(() => value.slice(0, 7)); // "2026-11"
  const [y, m] = shown.split("-").map(Number);
  const first = `${shown}-01`;
  const lead = (weekday(first) + 6) % 7; // weeks start on Monday
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const step = (by: number) => setShown(new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7));
  const arrow = "flex size-10 items-center justify-center rounded-[10px] border border-edge-strong disabled:opacity-30";

  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-edge-strong bg-canvas p-3">
      <div className="flex items-center gap-1.5">
        <button type="button" onClick={() => step(-1)} disabled={shown <= today.slice(0, 7)} aria-label="Föregående månad" className={arrow}>
          <ChevronLeft size={18} aria-hidden />
        </button>
        <span className="flex-1 text-center font-extrabold first-letter:uppercase">
          {MONTHS[m - 1]} {y}
        </span>
        <button type="button" onClick={() => step(1)} aria-label="Nästa månad" className={arrow}>
          <ChevronRight size={18} aria-hidden />
        </button>
      </div>
      <div aria-hidden className="grid grid-cols-7 text-center text-xs font-bold text-fg-subtle">
        {["M", "T", "O", "T", "F", "L", "S"].map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: lead }, (_, i) => (
          <span key={`b${i}`} />
        ))}
        {Array.from({ length: count }, (_, i) => {
          const day = `${shown}-${String(i + 1).padStart(2, "0")}`;
          const on = day === value;
          const past = day < today;
          return (
            <button
              key={day}
              type="button"
              disabled={past}
              onClick={() => onPick(day)}
              aria-pressed={on}
              aria-label={`${i + 1} ${MONTHS[m - 1]}`}
              className={`h-11 rounded-[10px] font-bold disabled:text-fg-subtle disabled:opacity-40 ${
                on
                  ? "bg-accent text-on-accent"
                  : day === today
                    ? "text-accent ring-[1.5px] ring-accent ring-inset"
                    : weekday(day) === 0
                      ? "text-fg-subtle hover:bg-raised"
                      : "hover:bg-raised"
              }`}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
    </div>
  );
}