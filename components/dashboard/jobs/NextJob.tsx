"use client";
// @map "Nästa jobb": the next booked job today that has not started yet, with Navigera, Ring and SMS.
// Used on the Jobb page and on the overview.

import { MapPin, MessageSquare, Phone } from "lucide-react";
import { mapsUrl, type Booking } from "@/lib/jobs";
import { clock, inText, nextJob, useNow } from "@/components/dashboard/overview/NextUp";

// The clock, the rule for "next" and the "om 25 min" text are shared with the overview card, so both always agree.
export default function NextJob({ jobs, today }: { jobs: Booking[]; today: string }) {
  const now = useNow();
  const next = nextJob(jobs, today, now);
  if (now === null || !next) return null;
  const address = next.customers?.address ?? "";
  const phone = next.customers?.phone ?? "";
  return (
    <article className="flex flex-col gap-2.5 rounded-2xl border border-accent/30 bg-raised p-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-extrabold tracking-wide text-accent uppercase">Nästa jobb · {inText(next.starts_at, now)}</span>
        <span className="font-extrabold tabular-nums">{clock.format(new Date(next.starts_at))}</span>
      </div>
      <div className="flex flex-col">
        <strong className="text-lg">{next.customers?.name ?? "Okänd"}</strong>
        <span className="text-fg-muted">
          {address}
          {next.services?.name ? ` · ${next.services.name}` : ""}
        </span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {/* No street: off, like Ring without a phone (a route to only "252 20 Helsingborg" is no route). */}
        <a
          href={address ? mapsUrl(next.customers) : undefined}
          target="_blank"
          rel="noreferrer"
          aria-disabled={!address}
          className={`press flex h-11 items-center justify-center gap-1.5 rounded-xl bg-accent font-extrabold text-on-accent ${address ? "" : "pointer-events-none opacity-40"}`}
        >
          <MapPin size={16} aria-hidden /> Navigera
        </a>
        <a
          href={phone ? `tel:${phone}` : undefined}
          aria-disabled={!phone}
          className={`press flex h-11 items-center justify-center gap-1.5 rounded-xl border border-edge-strong font-bold ${phone ? "" : "pointer-events-none opacity-40"}`}
        >
          <Phone size={16} aria-hidden /> Ring
        </a>
        {/* A text to the customer ("vi är på väg"), the same as SMS on the job card. */}
        <a
          href={phone ? `sms:${phone}` : undefined}
          aria-disabled={!phone}
          className={`press flex h-11 items-center justify-center gap-1.5 rounded-xl border border-edge-strong font-bold ${phone ? "" : "pointer-events-none opacity-40"}`}
        >
          <MessageSquare size={16} aria-hidden /> SMS
        </a>
      </div>
    </article>
  );
}
