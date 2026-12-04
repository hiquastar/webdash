"use client";
// @map Revenue card on the overview.
// Normally: this month's number with the glowing star line, and "12 månader" under it.
// Tap "12 månader": the year opens as 12 bars. Tap a bar: the number above shows that month.
// Tap "12 månader" again (now top right): back to this month.

import { useState } from "react";
import Sparkline from "@/components/dashboard/Sparkline";
import { MONTHS, MONTHS_SHORT } from "@/lib/jobs";
import { kr } from "@/lib/pricing";

type Month = { key: string; month: number; total: number };
type Props = { months: Month[]; cumulative: number[] };

const spring =
  "[transition-timing-function:var(--spring)] motion-reduce:transition-none";

export default function RevenueCard({ months, cumulative }: Props) {
  const last = months.length - 1;
  const [year, setYear] = useState(false);
  const [sel, setSel] = useState(last); // which bar is chosen
  const shown = year ? months[sel] : months[last];
  const total = months.reduce((sum, m) => sum + m.total, 0);
  const max = Math.max(...months.map((m) => m.total), 1);
  const thisYear = months[last].key.slice(0, 4);
  // "december 2025" for a month of last year, just "oktober" for this year.
  const name = `${MONTHS[shown.month]}${shown.key.slice(0, 4) !== thisYear ? ` ${shown.key.slice(0, 4)}` : ""}`;

  const open = () => setYear(true);
  const close = () => {
    setYear(false);
    setSel(last);
  };

  return (
    <section
      aria-labelledby="rev"
      className="flex min-w-0 flex-col rounded-2xl border border-edge bg-surface p-5 md:p-6"
    >
      {/* Month view: the number on the left, the star line to the right of it (under it when narrow).
          Year view: the number on the left, "12 månader" on the right. */}
      <div
        className={
          year
            ? "flex items-start justify-between gap-3"
            : "flex flex-wrap items-end justify-between gap-x-4 gap-y-3"
        }
      >
        <div className="flex min-w-0 flex-col">
          <h2
            id="rev"
            className="text-base font-normal first-letter:uppercase md:text-lg"
          >
            Intäkt {name}
          </h2>
          <span
            data-rev-total
            className="text-5xl leading-tight font-light tracking-[-0.03em] whitespace-nowrap tabular-nums md:text-6xl"
            aria-live="polite"
          >
            {kr.format(shown.total)}
          </span>
          {/* Month view: "12 månader" under the number. A tap opens the year. */}
          {!year && (
            <button
              type="button"
              onClick={open}
              aria-expanded={false}
              aria-controls="rev-year"
              className="press -ml-2 flex items-center gap-1 self-start rounded-lg px-2 py-0.5 text-sm text-fg-muted hover:bg-raised"
            >
              12 månader{" "}
              <strong className="text-fg tabular-nums">
                {kr.format(total)}
              </strong>
            </button>
          )}
        </div>

        {year ? (
          // Year view: "12 månader" in the top right corner. A tap goes back to this month.
          <button
            type="button"
            onClick={close}
            aria-expanded
            aria-controls="rev-year"
            aria-label={`12 månader ${kr.format(total)}. Tillbaka till ${MONTHS[months[last].month]}`}
            className="press -mr-2 flex shrink-0 flex-col items-end rounded-lg px-2 py-1 hover:bg-raised"
          >
            <span className="text-sm whitespace-nowrap text-fg-muted">
              12 månader
            </span>
            <span className="text-lg font-light whitespace-nowrap tabular-nums">
              {kr.format(total)}
            </span>
          </button>
        ) : (
          cumulative.length > 1 && (
            // The star line, only for this month. A tall box, so the line climbs diagonally.
            // Centered on the text block: the star sits level with the title, the tail with "12 månader".
            // mr-[5%]: a little in from the right edge, so the line balances the number instead of hugging the corner.
            <div className="mr-[5%] w-[140px] max-w-full self-center [&_svg]:h-auto [&_svg]:w-full">
              <Sparkline
                height={110}
                values={cumulative}
                label={`Intäkten växer till ${kr.format(months[last].total)} i ${MONTHS[months[last].month]}`}
              />
            </div>
          )
        )}
      </div>

      {/* The year. Opens with a spring (0fr to 1fr rows), the bars grow up one by one. */}
      <div
        id="rev-year"
        className={`grid transition-[grid-template-rows] duration-500 ${spring} ${year ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
      >
        <div className="overflow-hidden">
          <ol className="mt-5 grid h-32 grid-cols-12 items-end gap-1.5">
            {months.map((m, i) => {
              const on = i === sel;
              return (
                <li key={m.key} className="h-full">
                  <button
                    type="button"
                    tabIndex={year ? 0 : -1}
                    onClick={() => setSel(i)}
                    aria-pressed={on}
                    aria-label={`${MONTHS[m.month]} ${kr.format(m.total)}`}
                    className="press flex h-full w-full flex-col items-center justify-end gap-1.5"
                  >
                    <span
                      aria-hidden
                      className={`w-full origin-bottom rounded-md transition-[transform,background-color,box-shadow] duration-500 ${spring} ${
                        on ? "" : "bg-edge-strong"
                      }`}
                      style={{
                        height: `${Math.max(3, (m.total / max) * 100)}%`,
                        transform: year ? "scaleY(1)" : "scaleY(0)",
                        transitionDelay: year ? `${i * 30}ms` : "0ms",
                        ...(on
                          ? {
                              background: "var(--glint)",
                              boxShadow: "0 0 14px var(--glint)",
                            }
                          : {}),
                      }}
                    />
                    <span
                      aria-hidden
                      className={`text-[11px] font-bold ${on ? "text-fg" : "text-fg-subtle"}`}
                    >
                      {MONTHS_SHORT[m.month][0].toUpperCase()}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
}
