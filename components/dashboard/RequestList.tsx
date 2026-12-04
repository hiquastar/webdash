"use client";
// @map The list on Förfrågningar (app/dashboard/forfragningar/page.tsx): one card per booking request from the site.
// Bekräfta opens Ny bokning filled in from it (NewBookingButton with a request preset); Avböj closes it after a
// question (declineRequest). The rows are read by the page.

import { useState, useTransition } from "react";
import { Inbox } from "lucide-react";
import { NewBookingButton, type RequestPreset } from "@/components/dashboard/NewBookingProvider";
import { declineRequest } from "@/app/dashboard/actions";
import { TRAVEL, kr, type Line } from "@/lib/pricing";

export type RequestRow = {
  id: string;
  created_at: string;
  name: string;
  place: string;
  phone: string;
  email: string;
  plan: string | null;
  price: number;
  lines: Line[];
  message: string | null;
  known: boolean; // the customer exists already (same personnummer or phone)
  preset: RequestPreset;
};

const when = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const button = "press flex h-11 items-center justify-center rounded-xl px-4 font-semibold disabled:opacity-50";

export default function RequestList({ rows }: { rows: RequestRow[] }) {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");

  // Empty: a card like the rest of Jobb, saying what will show up here.
  if (!rows.length)
    return (
      <div className="flex flex-col items-center gap-2 rounded-2xl border border-edge bg-surface px-6 py-10 text-center">
        <Inbox size={28} strokeWidth={1.6} className="text-fg-subtle" aria-hidden />
        <p className="font-semibold">Inga nya förfrågningar</p>
        <p className="text-sm text-fg-muted">När en kund beställer på hemsidan hamnar det här.</p>
      </div>
    );
  return (
    <div className="flex flex-col gap-3">
      {message && (
        <p role="alert" className="text-warn">
          {message}
        </p>
      )}
      {rows.map((r) => (
        <article key={r.id} className="flex flex-col gap-3 rounded-2xl border border-edge bg-surface p-4">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="min-w-0 truncate text-lg font-semibold">{r.name}</h2>
            <span className="shrink-0 font-num text-lg tabular-nums">{kr.format(r.price)}</span>
          </div>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
            <dt className="text-fg-muted">Adress</dt>
            <dd>{r.place}</dd>
            <dt className="text-fg-muted">Kontakt</dt>
            <dd className="break-words">
              <a href={`tel:${r.phone}`} className="underline underline-offset-2">{r.phone}</a> · {r.email}
            </dd>
            <dt className="text-fg-muted">Fönster</dt>
            <dd>
              {r.lines
                .filter((l) => l.section !== TRAVEL)
                .map((l) => `${l.name} ×${l.qty}${l.inside ? " (in och ut)" : ""}`)
                .join(", ")}
              {/* The Resa zone of the postcode, part of the price. */}
              {r.lines.filter((l) => l.section === TRAVEL).map((l) => ` · Resa ${l.name}`)}
            </dd>
            <dt className="text-fg-muted">Önskar</dt>
            <dd>{r.plan ?? "Engång"}</dd>
            {r.message && (
              <>
                <dt className="text-fg-muted">Meddelande</dt>
                <dd className="break-words">{r.message}</dd>
              </>
            )}
          </dl>
          <p className="text-xs text-fg-subtle">
            Skickad {when.format(new Date(r.created_at))}
            {r.known ? " · befintlig kund" : " · ny kund"}
          </p>
          <div className="flex gap-2">
            <NewBookingButton preset={{ request: r.preset }} className={`${button} flex-1 bg-accent text-on-accent`}>
              Bekräfta och boka tid
            </NewBookingButton>
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                if (!window.confirm(`Avböj förfrågan från ${r.name}? Kunden får inget meddelande.`)) return;
                startTransition(async () => {
                  const result = await declineRequest(r.id);
                  setMessage(result.ok ? "" : result.message);
                });
              }}
              className={`${button} border border-edge-strong hover:bg-fg/5`}
            >
              Avböj
            </button>
          </div>
        </article>
      ))}
    </div>
  );
}
