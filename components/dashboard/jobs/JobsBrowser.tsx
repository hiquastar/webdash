"use client";
// @map Calendar and job list that react instantly. Picking a day or a status filters jobs
// already in the browser, then only updates the address bar. No trip to the server.

import { useState, type ReactNode } from "react";
import { CalendarDays } from "lucide-react";
import NextJob from "@/components/dashboard/jobs/NextJob";
import { useRouter, useSearchParams } from "next/navigation";
import MonthCalendar from "@/components/dashboard/jobs/MonthCalendar";
import WeekCalendar from "@/components/dashboard/jobs/WeekCalendar";
import { useSwipe } from "@/components/dashboard/useSwipe";
import Segmented from "@/components/dashboard/Segmented";
import FilterChips from "@/components/dashboard/FilterChips";
import JobPanel from "@/components/dashboard/jobs/JobPanel";
import { NewBookingButton } from "@/components/dashboard/NewBookingProvider";
import type { Booking } from "@/lib/jobs";
import { STATUS, isStatus } from "@/lib/status";
import { calendar, dateKey, daysInMonth, groupByWeek, keyOf, type Month } from "@/lib/jobs";

type Props = {
  month: Month;
  title: string;
  jobs: Booking[];
  today: string;
  defaultDay: number | null; // today's date when this is the current month, else null
  prevHref: string;
  nextHref: string;
  todayHref: string;
  side: ReactNode; // month totals and year bars, rendered on the server
};

// Same order as a job goes: booked, in progress, done. No chip for Avbokade: cancelled jobs
// still show (faded) under Alla, and one chip less keeps the row short enough for a phone.
const FILTERS = [
  ["", "Alla"],
  ["confirmed", "Bokade"],
  ["in_progress", "Pågår"],
  ["done", "Klara"],
] as const;
const shortDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "UTC", day: "numeric", month: "short" });
const longDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });

export default function JobsBrowser({ month, title, jobs, today, defaultDay, prevHref, nextHref, todayHref, side }: Props) {
  // 1. Read the choice from the address bar, so F5 and the Back button keep working.
  const params = useSearchParams();
  const d = params.get("d");
  const dNum = Number(d);
  // A day that the month does not have (?d=31 in November) falls back to the default, never to 1 December.
  const selected = d === "alla" ? null : Number.isInteger(dNum) && dNum >= 1 && dNum <= daysInMonth(month) ? dNum : defaultDay;
  // The last day you looked at, so "Visa hela månaden" can take you back to it.
  // Updated while drawing (a React pattern for values that follow another value), no effect needed.
  const [lastDay, setLastDay] = useState(selected);
  if (selected && selected !== lastDay) setLastDay(selected);
  const backTo = lastDay ?? defaultDay;
  // "Idag" for today, otherwise "20 okt".
  const dayLabel = (day: number) =>
    day === defaultDay ? "Idag" : shortDay.format(new Date(Date.UTC(month.year, month.month, day))).replace(".", "");
  const statusParam = params.get("status") ?? "";
  const status = isStatus(statusParam) ? statusParam : "";
  // Into another month (the arrows, a swipe, the week calendar, Idag): the chosen status goes along. Added here,
  // not on the server: the chips change the status in the address bar only, the server never sees it.
  const keepStatus = status ? `&status=${status}` : "";
  const prevLink = prevHref + keepStatus;
  const nextLink = nextHref + keepStatus;
  const todayLink = todayHref + keepStatus;

  // 2. Change the address bar without loading the page again.
  //    Next.js notices pushState and useSearchParams() above gets the new value.
  function update(change: { d?: string; status?: string }) {
    const next = new URLSearchParams(params.toString());
    if (change.d !== undefined) next.set("d", change.d);
    if (change.status !== undefined) {
      if (change.status) next.set("status", change.status);
      else next.delete("status");
    }
    window.history.pushState(null, "", `?${next.toString()}`);
  }

  // 3. Filter what is already here.
  const cal = calendar(month, jobs, today);
  const inView = jobs.filter((b) => !selected || keyOf(b.starts_at) === dateKey(month, selected));
  const shown = inView.filter((b) => !status || b.status === status);
  // Step a day (or a month) from the list swipe. Another month asks the server for it.
  const router = useRouter();
  const stepDay = (by: number) => {
    if (selected === null) {
      router.push(by < 0 ? prevLink : nextLink, { scroll: false });
      return;
    }
    const d = new Date(Date.UTC(month.year, month.month, selected + by));
    if (d.getUTCMonth() === month.month) update({ d: String(d.getUTCDate()) });
    else router.push(`/dashboard/jobb?m=${d.toISOString().slice(0, 7)}&d=${d.getUTCDate()}${keepStatus}`, { scroll: false });
  };
  const list = useSwipe<HTMLDivElement>({ onPrev: () => stepDay(-1), onNext: () => stepDay(1) });
  const groups = selected
    ? [{ title: longDay.format(new Date(Date.UTC(month.year, month.month, selected))), sub: "", jobs: shown }]
    : groupByWeek(shown, month);

  return (
    <div className="flex flex-col gap-5 px-4 py-5 md:px-10 @4xl/main:flex-row @4xl/main:items-start">
      {/* Two columns only when the page itself is wide enough (container query on <main>),
          not when the window is: the sidebar on PC takes room too. */}
      <aside className="flex flex-col gap-3.5 @4xl/main:sticky @4xl/main:top-5 @4xl/main:w-[340px] @4xl/main:shrink-0">
        {/* Phones and tablets: the week that opens into a month. PC: the month calendar. */}
        <div className="@4xl/main:hidden">
          <WeekCalendar
            month={month}
            days={cal.days}
            lead={cal.lead}
            selected={selected}
            anchor={backTo ?? 1}
            today={today}
            todayHref={todayLink}
            keep={keepStatus}
            onPick={(day) => update({ d: String(day) })}
          />
        </div>
        <div className="hidden @4xl/main:block">
        <MonthCalendar
          title={title}
          lead={cal.lead}
          days={cal.days}
          selected={selected}
          onPick={(day) => update({ d: day === selected ? "alla" : String(day) })}
          prevHref={prevLink}
          nextHref={nextLink}
          todayHref={todayLink}
          // In this month the Idag/Hela månaden switch does the job, so the calendar shows no Idag button here.
          showToday={!defaultDay}
        />
        </div>
        {/* Month totals and the year: PC only. On a phone the day comes first. */}
        <div className="hidden flex-col gap-3.5 @4xl/main:flex">{side}</div>
      </aside>

      <div className="@container/col flex min-w-0 flex-1 flex-col gap-3.5">
        {/* The status chips (the same look as on Kunder, with how many jobs are in the day or month shown),
            and on PC the day or month switch next to them. */}
        <div className="flex items-center justify-between gap-2">
          <FilterChips
            label="Filtrera på status"
            value={status}
            // The dot has the same color as the status button on each job.
            chips={FILTERS.map(([value, label]) => ({
              value,
              label,
              count: value ? inView.filter((b) => b.status === value).length : inView.length,
              dot: value ? STATUS[value].dot : undefined,
            }))}
            onPick={(value) => update({ status: value })}
          />

          {/* Day or whole month, icons only. The day icon carries the date it shows (or would show), like a desk calendar.
              Only next to the month calendar: otherwise the week calendar does this (one week = days, pulled open = month). */}
          <Segmented
            value={selected ? "dag" : "manad"}
            label="Visa dag eller månad"
            pill="rounded-full bg-accent"
            className="relative hidden shrink-0 gap-1 rounded-full @4xl/main:flex"
          >
            <button
              data-seg
              type="button"
              aria-pressed={!!selected}
              aria-label={`Visa ${dayLabel(selected ?? backTo ?? 1)}`}
              title={dayLabel(selected ?? backTo ?? 1)}
              onClick={() => update({ d: String(selected ?? backTo ?? 1) })}
              className={`press relative flex size-10 items-center justify-center rounded-full border ${
                selected ? "border-transparent text-on-accent" : "border-edge text-fg-muted hover:bg-fg/5 hover:text-fg"
              }`}
            >
              <DayIcon day={selected ?? backTo ?? 1} />
            </button>
            <button
              data-seg
              type="button"
              aria-pressed={!selected}
              aria-label="Visa hela månaden"
              title="Hela månaden"
              onClick={() => update({ d: "alla" })}
              className={`press relative flex size-10 items-center justify-center rounded-full border ${
                !selected ? "border-transparent text-on-accent" : "border-edge text-fg-muted hover:bg-fg/5 hover:text-fg"
              }`}
            >
              <CalendarDays size={18} aria-hidden />
            </button>
          </Segmented>
          {/* Phones and tablets: no room for both, so one button that switches to the other view. It shows where
              a tap goes: the month icon while a day is shown, the day (with its date) while the month is shown. */}
          <button
            type="button"
            onClick={() => update({ d: selected ? "alla" : String(backTo ?? 1) })}
            aria-label={selected ? "Visa hela månaden" : `Visa ${dayLabel(backTo ?? 1)}`}
            title={selected ? "Hela månaden" : dayLabel(backTo ?? 1)}
            // The accent colour, like the chosen button of the pair on PC: easy to find at the end of the chips.
            className="press flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent @4xl/main:hidden"
          >
            {selected ? <CalendarDays size={18} aria-hidden /> : <DayIcon day={backTo ?? 1} />}
          </button>
        </div>
        {selected !== null && dateKey(month, selected) === today && (
          <NextJob jobs={jobs} today={today} />
        )}
        {/* Swipe the list sideways: next or previous day (or month, when the whole month is shown). */}
        <div ref={list} className="touch-pan-y">
          <JobPanel groups={groups} all={jobs} today={today} />
        </div>
        {jobs.length === 0 && (
          <p className="text-center text-sm text-fg-subtle">
            Inga bokningar i {title.toLowerCase()}. <NewBookingButton className="font-bold text-accent">Ny bokning</NewBookingButton>
          </p>
        )}
      </div>
    </div>
  );
}

// A calendar icon with the real date inside, drawn like the lucide icons around it (same size and lines).
function DayIcon({ day }: { day: number }) {
  return (
    <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M8 2v4M16 2v4" />
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M3 10h18" />
      <text x="12" y="19.2" textAnchor="middle" fontSize={day > 9 ? 9.5 : 10.5} fontWeight={800} fill="currentColor" stroke="none">
        {day}
      </text>
    </svg>
  );
}
