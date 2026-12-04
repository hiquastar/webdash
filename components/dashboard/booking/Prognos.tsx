// @map The visits in the Ny bokning summary, as a timeline: one dot per visit, the day left, the time right,
// a year row when the year changes. Engång: the one visit ("Besök"). Abonnemang: the first visit and the
// next ones that are booked with it ("Prognos"). Narrow (a phone): one short line per visit.
// Wide (the PC panel): roomier, with the whole reason under a moved visit.

import type { Visit } from "@/components/dashboard/booking/useVisits";

const day = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", weekday: "short", day: "numeric", month: "short" });
const year = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", year: "numeric" });
const clock = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", hour: "2-digit", minute: "2-digit" });

type Props = {
  title: string; // "Besök" or "Prognos"
  visits: Visit[]; // the first one is the day picked in Datum
  minutes: number; // one visit
  windows: number;
  note?: string; // shown instead of the list, when the next visits could not be worked out
};

export default function Prognos({ title, visits, minutes, windows, note }: Props) {
  return (
    // The card is the container (not the window), so it follows the room it really has.
    <div className="@container/prog flex flex-col gap-1.5 border-t border-dashed border-edge-strong pt-2.5">
      <div className="flex items-baseline justify-between gap-2 text-xs text-fg-subtle @min-[22.5rem]/prog:text-[13px]">
        <b className="text-sm font-semibold text-fg">{title}</b>
        <span className="font-num tabular-nums">
          {minutes} min · {windows} fönster
        </span>
      </div>
      <ol className="flex flex-col">
        {visits.flatMap((v, i) => {
          const start = new Date(v.startsAt);
          const end = new Date(start.getTime() + minutes * 60_000);
          const y = year.format(start);
          // A year row when this visit is in another year than the one before.
          const newYear = i > 0 && y !== year.format(new Date(visits[i - 1].startsAt));
          const kind = i === 0 && visits.length > 1 ? "first" : v.clash ? "moved" : "";
          // The word that always shows, and the rest that only fits on a wide card.
          const sub = kind === "first" ? ["Första", " besök"] : kind === "moved" ? ["Flyttad", `, krock kl. ${v.clash}`] : null;
          const rows = [];
          if (newYear) {
            rows.push(
              <li key={`y${y}`} className="grid grid-cols-[10px_1fr] gap-x-2.5 py-px @min-[22.5rem]/prog:gap-x-3 @min-[22.5rem]/prog:pt-1">
                <span aria-hidden className="relative before:absolute before:inset-y-0 before:left-1 before:w-0.5 before:bg-edge" />
                <span className="text-[10px] font-semibold tracking-[0.08em] text-fg-subtle @min-[22.5rem]/prog:text-[11px]">{y}</span>
              </li>,
            );
          }
          rows.push(
            <li
              key={v.startsAt}
              className={`relative grid grid-cols-[10px_1fr_auto] items-center gap-x-2.5 py-[3px] text-[13px] before:absolute before:inset-y-0 before:left-1 before:w-0.5 before:bg-edge first:before:top-1/2 last:before:bottom-1/2 @min-[22.5rem]/prog:items-start @min-[22.5rem]/prog:gap-x-3 @min-[22.5rem]/prog:py-[5px] @min-[22.5rem]/prog:text-sm @min-[22.5rem]/prog:first:before:top-3 @min-[22.5rem]/prog:last:before:bottom-[calc(100%-12px)]`}
            >
              <span
                aria-hidden
                className={`relative size-2.5 rounded-full border-2 @min-[22.5rem]/prog:mt-1 ${
                  kind === "first" ? "border-accent bg-accent" : kind === "moved" ? "border-warn bg-warn" : "border-edge-strong bg-surface"
                }`}
              />
              <span className="min-w-0">
                <span className="font-semibold whitespace-nowrap text-fg">{day.format(start)}</span>
                {sub && (
                  <span className={`ml-1.5 text-xs font-medium @min-[22.5rem]/prog:ml-0 @min-[22.5rem]/prog:block ${kind === "first" ? "text-accent" : "text-warn"}`}>
                    {sub[0]}
                    <span className="hidden @min-[22.5rem]/prog:inline">{sub[1]}</span>
                    {/* A phone shows only "Flyttad": the reason is still read out. */}
                    <span className="sr-only @min-[22.5rem]/prog:hidden">{sub[1]}</span>
                  </span>
                )}
              </span>
              <span className={`font-num whitespace-nowrap tabular-nums ${kind === "moved" ? "text-warn" : "text-fg-muted"}`}>
                {clock.format(start)}–{clock.format(end)}
              </span>
            </li>,
          );
          return rows;
        })}
      </ol>
      {note && <p className="text-sm text-warn">{note}</p>}
    </div>
  );
}
