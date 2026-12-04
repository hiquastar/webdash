// @map Overview page, laid out like the design:
// the title, then Intäkt and Nästa jobb side by side, "Öppna Jobb", and Idag as one clean list.

import { redirect } from "next/navigation";
import { CalendarDays, CircleCheck, ClipboardList, Plus } from "lucide-react";
import { getSession } from "@/lib/auth";
import { NewBookingButton } from "@/components/dashboard/NewBookingProvider";
import HeaderSearch from "@/components/dashboard/HeaderSearch";
import RevenueCard from "@/components/dashboard/overview/RevenueCard";
import NextUp from "@/components/dashboard/overview/NextUp";
import TodayList from "@/components/dashboard/overview/TodayList";
import { monthCumulative, revenueByMonth } from "@/lib/insights";
import { and, eq, gte, lt } from "drizzle-orm";
import { bookings } from "@/lib/db/schema";
import { findJobs, revenuePerMonth } from "@/lib/db/bookings";
import { DAY, keyOf, monthWindow, parseMonth, shiftMonth, todayKey, type Booking } from "@/lib/jobs";

export const metadata = { title: "Översikt" };

const longDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Stockholm",
  weekday: "long",
  day: "numeric",
  month: "long",
});
// The day in short for the label next to the title: "Tis 20 okt".
const shortDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", weekday: "short", day: "numeric", month: "short" });
// A small framed label next to the title (the same as on Kunder).
const dayLabel = "h-8 items-center gap-1.5 rounded-[10px] border border-edge-strong px-2.5 text-sm md:text-base";
const label = `flex ${dayLabel}`;

export default async function OverviewPage() {
  if (!(await getSession())) redirect("/login");

  const now = new Date();
  const today = todayKey(now);

  // Three small questions, all at the same time.
  const thisMonth = parseMonth(undefined, today);
  const month = monthWindow(thisMonth);
  const { data: [near, monthDone, months], error } = await Promise.all([
    // a) today's jobs: a day on each side, then keyOf() picks the Swedish day (summer time safe)
    findJobs(and(gte(bookings.starts_at, new Date(now.getTime() - DAY).toISOString()), lt(bookings.starts_at, new Date(now.getTime() + 2 * DAY).toISOString()))),
    // b) this month's finished jobs, for the running total
    findJobs(and(eq(bookings.status, "done"), gte(bookings.starts_at, month.from), lt(bookings.starts_at, month.to))),
    // c) revenue per Swedish month for 12 months, like { month: "2026-10", total: 8450 }
    revenuePerMonth(monthWindow(shiftMonth(thisMonth, -11)).from),
  ]).then(
    (data) => ({ data, error: "" }),
    // The page still draws, with the reason on top.
    (e: Error) => ({ data: [[] as Booking[], [] as Booking[], [] as { month: string; total: number }[]] as const, error: e.message }),
  );

  const todayJobs = near.filter((b) => keyOf(b.starts_at) === today && b.status !== "cancelled");
  const done = todayJobs.filter((b) => b.status === "done").length;
  const date = longDate.format(now);

  return (
    <div className="flex flex-col gap-6 px-4 pt-6 pb-8 md:px-10 md:pt-9">
      {/* Big, light title with today next to it. */}
      {/* @container/head: the search beside the title sizes itself to the room left on this line. */}
      <header className="@container/head flex flex-wrap items-center gap-3">
        {/* The title and today on one line, as small framed labels like on Kunder: the day, today's jobs, and how
            many are done. The full words stay as their names for screen readers and on hover. */}
        {/* items-center, like the header: the title and its labels share the middle line of the search button,
            the mark every page lines up on, so nothing jumps when switching between Översikt, Jobb and Kunder. */}
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
          <h1 className="text-[34px] leading-none font-normal tracking-tight md:text-[40px]">Översikt</h1>
          <span className="flex flex-wrap items-center gap-2 text-fg-muted">
            {/* The day only with room (not on a phone), so the search stays on the title's line. */}
            <span className={`${dayLabel} hidden @md/head:flex`} title={date}>
              <CalendarDays size={17} aria-hidden />
              <span className="first-letter:uppercase">{shortDate.format(now).replace(".", "")}</span>
            </span>
            <span className={label} title={`${todayJobs.length} jobb idag`}>
              <ClipboardList size={17} aria-hidden />
              <span className="font-num tabular-nums">{todayJobs.length}</span>
              <span className="sr-only">jobb idag</span>
            </span>
            <span className={label} title={`${done} klara`}>
              <CircleCheck size={17} aria-hidden />
              <span className="font-num tabular-nums">{done}</span>
              <span className="sr-only">klara</span>
            </span>
          </span>
        </div>
        {/* Search every job (job or customer number, name, phone ...): the results open on Jobb. */}
        <HeaderSearch action="/dashboard/jobb" q="" label="Sök i alla jobb" placeholder="Sök jobbnr, kundnr, kund, telefon, adress" />
        <div className="hidden items-center gap-2 md:flex">
          {/* The same button on Översikt, Jobb and Kunder, so the search sits in one place on all three: "+ Ny bokning" with
              room (43rem), else a square +. */}
          <NewBookingButton className="press hidden size-11 shrink-0 items-center justify-center gap-2 rounded-[12px] border border-dashed border-edge-strong text-fg hover:bg-fg/5 md:inline-flex @[43rem]/head:w-40 @[43rem]/head:rounded-[14px]">
            <Plus size={16} strokeWidth={2} aria-hidden />
            <span className="sr-only @[43rem]/head:not-sr-only">Ny bokning</span>
          </NewBookingButton>
        </div>
      </header>

      {error && (
        <p role="alert" className="text-warn">
          Kunde inte hämta bokningar: {error}
        </p>
      )}

      {/* Intäkt and Nästa jobb side by side on wide screens, under each other on phones. */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <RevenueCard months={revenueByMonth(months, today)} cumulative={monthCumulative(monthDone, today)} />
        <NextUp jobs={todayJobs} today={today} />
      </div>

      <TodayList jobs={todayJobs} today={today} />
    </div>
  );
}
