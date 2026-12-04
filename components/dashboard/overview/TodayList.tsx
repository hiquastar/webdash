"use client";
// @map "Idag" on the overview: today's jobs as one clean list (a few a day, so no search field).
// Each row: time, customer, address and service, and the status button (Bokad, Nästa, Pågår, Klar):
// a tap on it changes the status right here. The next job is lifted a little. A tap on the row opens the job's details.

import { useCallback, useState } from "react";
import JobSheet from "@/components/dashboard/jobs/JobSheet";
import type { Booking } from "@/lib/jobs";
import { clock, nextJob, useNow } from "@/components/dashboard/overview/NextUp";
import StatusButton from "@/components/dashboard/StatusButton";

type Props = { jobs: Booking[]; today: string };

export default function TodayList({ jobs, today }: Props) {
  const now = useNow();
  const next = nextJob(jobs, today, now);
  const [openId, setOpenId] = useState<string | null>(null);
  const close = useCallback(() => setOpenId(null), []);
  const job = openId ? jobs.find((b) => b.id === openId) : undefined;
  // The open job left the list (moved to another day, or deleted): forget it, or the sheet would pop up again later.
  if (openId && !job) setOpenId(null);

  return (
    <section aria-labelledby="idag" className="flex flex-col gap-4">
      <h2 id="idag" className="mt-2 text-3xl font-normal md:text-4xl">
        Idag
      </h2>

      <ul className="flex flex-col gap-1 rounded-2xl border border-edge bg-surface p-2">
        {jobs.map((b) => {
          const isNext = b.id === next?.id;
          // Lifted only among others: a lone job in the card looked like a box in a box (the Nästa tag says it anyway).
          const lifted = isNext && jobs.length > 1;
          const name = b.customers?.name ?? "Okänd";
          return (
            // Two buttons side by side (a button may not hold another): the row opens the details, the tag changes the status.
            <li
              key={b.id}
              className={`flex items-center gap-2 rounded-xl pr-2 ${lifted ? "bg-raised shadow-[0_8px_18px_-12px_rgb(0_0_0/0.4)]" : "hover:bg-fg/5"}`}
            >
              <button type="button" onClick={() => setOpenId(b.id)} className="press flex min-w-0 flex-1 items-center gap-4 rounded-xl py-2.5 pl-3.5 text-left">
                <span className="w-14 shrink-0 text-[17px] font-medium tabular-nums">{clock.format(new Date(b.starts_at))}</span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-base">{name}</span>
                  <span className="truncate text-[13px] text-fg-muted">
                    {[b.customers?.address, b.services?.name].filter(Boolean).join(" · ")}
                  </span>
                </span>
              </button>
              <StatusButton id={b.id} status={b.status} name={name} next={isNext} />
            </li>
          );
        })}
        {jobs.length === 0 && (
          <li className="px-4 py-6 text-center text-fg-muted">Inga jobb idag.</li>
        )}
      </ul>

      {job && <JobSheet job={job} today={today} onClose={close} />}
    </section>
  );
}
