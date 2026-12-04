// @map List of jobs on the Jobb page, in groups (one day or one week each), with a status button per job.
// Tapping the name opens the job details (when onOpen is given).
// Columns appear by the width the list really has (container query), not by the window width.

import StatusButton from "@/components/dashboard/StatusButton";
import type { Booking } from "@/lib/jobs";
import { isOpen, keyOf, type Group } from "@/lib/jobs";
import { kr } from "@/lib/pricing";

const day = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", weekday: "short", day: "numeric" });
const clock = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", hour: "2-digit", minute: "2-digit" });

function meta(jobs: Booking[]) {
  const live = jobs.filter((b) => b.status !== "cancelled");
  return `${live.length} jobb · ${kr.format(live.reduce((sum, b) => sum + b.price_sek, 0))}`;
}

type Props = { groups: Group[]; today: string; onOpen?: (id: string) => void };

export default function JobList({ groups, today, onOpen }: Props) {
  if (groups.length === 0) {
    return <p className="rounded-2xl border border-edge bg-surface p-8 text-center text-fg-muted">Inga jobb här.</p>;
  }

  return (
    <div className="@container/list flex flex-col gap-3.5">
      {groups.map((g) => (
        <section key={g.title} className="overflow-hidden rounded-2xl border border-edge bg-surface">
          <header className="flex items-baseline justify-between gap-3 bg-raised px-4 py-3 @lg/list:px-5">
            <h3 className="font-extrabold">
              {g.title} <span className="font-semibold text-fg-muted">{g.sub}</span>
            </h3>
            <span className="text-sm text-fg-muted">{meta(g.jobs)}</span>
          </header>
          <ul>
            {g.jobs.map((b) => (
              <li
                key={b.id}
                className={`flex items-center gap-3 border-t border-edge px-4 py-2.5 @lg/list:gap-4 @lg/list:px-5 ${
                  b.status === "cancelled" ? "opacity-60" : ""
                }`}
              >
                <span className="flex w-12 shrink-0 flex-col">
                  <span className="font-extrabold tabular-nums">{clock.format(new Date(b.starts_at))}</span>
                  <span className="text-xs text-fg-subtle">{day.format(new Date(b.starts_at))}</span>
                </span>
                <button
                  type="button"
                  onClick={() => onOpen?.(b.id)}
                  disabled={!onOpen}
                  // Name above the address, always: side by side they each got half the room and both were cut off.
                  className="flex min-h-11 min-w-0 flex-1 flex-col justify-center rounded-lg text-left enabled:hover:text-accent"
                >
                  <span className="truncate font-bold">{b.customers?.name ?? "Okänd"}</span>
                  <span className="truncate text-sm text-fg-muted">
                    {b.customers?.address ?? ""}
                    <span className="@lg/list:hidden"> · {kr.format(b.price_sek)}</span>
                  </span>
                </button>
                <span className="hidden w-32 shrink-0 text-fg-muted @2xl/list:block">{b.services?.name ?? ""}</span>
                <span className="hidden w-20 shrink-0 text-right font-bold tabular-nums @lg/list:block">{kr.format(b.price_sek)}</span>
                {keyOf(b.starts_at) < today && isOpen(b) && (
                  <span className="hidden text-xs font-extrabold text-warn @md/list:block">ÅTGÄRDA</span>
                )}
                <StatusButton id={b.id} status={b.status} name={b.customers?.name ?? "kunden"} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
