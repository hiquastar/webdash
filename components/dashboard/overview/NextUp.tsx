"use client";
// @map "Nästa jobb" card on the overview: the time big and thin, who and where, and Navigera / Ring / SMS.
// Also exports clock, useNow(), nextJob() and inText(), so the Idag list and the Jobb page's NextJob agree with it.

import { useEffect, useState } from "react";
import { MapPin, MessageSquare, Phone } from "lucide-react";
import { keyOf, mapsUrl, type Booking } from "@/lib/jobs";

export const clock = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Stockholm",
  hour: "2-digit",
  minute: "2-digit",
});

// The clock, read in the browser after loading (so server and browser never disagree), every 30 s.
export function useNow() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

// The next booked job today that has not started yet.
export function nextJob(jobs: Booking[], today: string, now: number | null) {
  if (now === null) return undefined;
  return jobs
    .filter((b) => b.status === "confirmed" && keyOf(b.starts_at) === today && Date.parse(b.starts_at) > now)
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0];
}

// "om 25 min" or "om 1 h 5 min": how long until a job starts.
export function inText(startsAt: string, now: number) {
  const mins = Math.round((Date.parse(startsAt) - now) / 60_000);
  return mins >= 60 ? `om ${Math.floor(mins / 60)} h ${mins % 60} min` : `om ${mins} min`;
}

export default function NextUp({ jobs, today }: { jobs: Booking[]; today: string }) {
  const now = useNow();
  const next = nextJob(jobs, today, now);
  const address = next?.customers?.address ?? "";
  const phone = next?.customers?.phone ?? "";
  const ghost =
    "press flex h-10 items-center gap-1.5 rounded-xl border border-dashed border-edge-strong px-3.5 text-sm hover:bg-fg/5";

  return (
    <section aria-labelledby="next" className="flex min-w-0 flex-col gap-2 rounded-2xl border border-edge bg-surface p-5 md:p-6">
      <h2 id="next" className="text-base font-normal md:text-lg">
        Nästa jobb
      </h2>
      {now === null ? (
        <span className="h-[88px]" aria-hidden />
      ) : next ? (
        <>
          <div className="flex items-baseline gap-3">
            <span className="text-5xl leading-tight font-light tabular-nums">{clock.format(new Date(next.starts_at))}</span>
            <span className="text-sm text-fg-subtle">{inText(next.starts_at, now)}</span>
          </div>
          <span className="truncate text-base">
            {next.customers?.name ?? "Okänd"}
            {address && <span className="text-fg-muted"> · {address}</span>}
          </span>
          <div className="mt-auto flex gap-2 pt-3">
            {/* No street: off, like Ring without a phone. */}
            <a
              href={address ? mapsUrl(next?.customers ?? null) : undefined}
              target="_blank"
              rel="noreferrer"
              aria-disabled={!address}
              className={`${ghost} ${address ? "" : "pointer-events-none opacity-40"}`}
            >
              <MapPin size={15} aria-hidden /> Navigera
            </a>
            <a
              href={phone ? `tel:${phone}` : undefined}
              aria-disabled={!phone}
              className={`${ghost} ${phone ? "" : "pointer-events-none opacity-40"}`}
            >
              <Phone size={15} aria-hidden /> Ring
            </a>
            {/* A text to the customer ("vi är på väg"), the same as SMS on the job card. */}
            <a
              href={phone ? `sms:${phone}` : undefined}
              aria-disabled={!phone}
              className={`${ghost} ${phone ? "" : "pointer-events-none opacity-40"}`}
            >
              <MessageSquare size={15} aria-hidden /> SMS
            </a>
          </div>
        </>
      ) : (
        <p className="text-fg-muted">Inga fler jobb idag.</p>
      )}
    </section>
  );
}
