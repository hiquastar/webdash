// @map "Att åtgärda": jobs whose time has passed but are still Bokad or Pågår. Their money is missing from revenue.

import { Check } from "lucide-react";
import AttentionActions from "@/components/dashboard/jobs/AttentionActions";
import { keyOf, type Booking } from "@/lib/jobs";
import { STATUS, isStatus } from "@/lib/status";
import { kr } from "@/lib/pricing";

const when = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", weekday: "long", day: "numeric", month: "short" });
const clock = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", hour: "2-digit", minute: "2-digit" });
const ago = new Intl.RelativeTimeFormat("sv-SE", { numeric: "auto" });

export default function AttentionList({ jobs, nowMs }: { jobs: Booking[]; nowMs: number }) {
  if (jobs.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-2xl border border-edge bg-surface px-5 py-12 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-success-soft text-success">
          <Check size={24} strokeWidth={3} aria-hidden />
        </span>
        <strong className="text-[17px]">Allt är i ordning</strong>
        <span className="text-fg-muted">Alla passerade jobb har en status.</span>
      </div>
    );
  }

  const missing = jobs.reduce((sum, b) => sum + b.price_sek, 0);

  return (
    <div className="flex flex-col gap-4">
      <p className="rounded-xl border border-warn/30 bg-warn-soft px-4 py-3.5">
        <strong className="text-warn">{jobs.length} jobb</strong> har passerat men är inte markerade som klara.{" "}
        <strong>{kr.format(missing)}</strong> saknas i intäkten tills de är klara.
      </p>
      <ul className="overflow-hidden rounded-2xl border border-edge bg-surface">
        {jobs.map((b) => {
          const status = isStatus(b.status) ? STATUS[b.status] : STATUS.confirmed;
          // Whole Swedish days between the job's day and today, not hours: a job at 08:00 seen at 21:00 is "i dag".
          const days = Math.round((Date.parse(keyOf(b.starts_at)) - Date.parse(keyOf(new Date(nowMs).toISOString()))) / 86400000);
          return (
            <li
              key={b.id}
              className="flex flex-col gap-3 border-t border-edge px-4 py-3.5 first:border-t-0 sm:flex-row sm:items-center sm:gap-5 md:px-5"
            >
              <span className="flex flex-col sm:w-40">
                <span className="font-extrabold first-letter:uppercase">{when.format(new Date(b.starts_at))}</span>
                <span className="text-sm text-warn">
                  {clock.format(new Date(b.starts_at))} · {ago.format(days, "day")}
                </span>
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-bold">{b.customers?.name ?? "Okänd"}</span>
                <span className="text-sm text-fg-muted">
                  {b.customers?.address ?? ""} · {b.services?.name ?? ""} · {kr.format(b.price_sek)}
                </span>
              </span>
              <span className={`hidden justify-center sm:inline-flex ${status.className}`}>{status.label}</span>
              <AttentionActions id={b.id} name={b.customers?.name ?? "kunden"} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
