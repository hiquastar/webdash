"use client";
// @map Papperskorg on Inställningar: the jobs deleted with Ta bort (newest first), each with Återställ, which puts
// the job back as it was (restoreBooking in app/dashboard/actions.ts), and for an admin Ta bort för gott
// (purgeTrash). The rows are read by the page next to it.

import { useState, useTransition } from "react";
import { RotateCcw, Trash2 } from "lucide-react";
import { purgeTrash, restoreBooking } from "@/app/dashboard/actions";
import { kr } from "@/lib/pricing";

export type TrashRow = { id: number; who: string; when: string; price: number; status: string; deleted: string };

// A square icon button on a phone; the word shows when the page is wide enough.
const button = "press flex h-10 min-w-10 shrink-0 items-center justify-center gap-2 rounded-xl border px-2.5 text-sm disabled:opacity-50";

export default function Papperskorg({ rows, admin }: { rows: TrashRow[]; admin: boolean }) {
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState<number | null>(null);
  const [message, setMessage] = useState("");

  function run(id: number, action: () => Promise<{ ok: boolean; message: string }>) {
    setBusy(id);
    startTransition(async () => {
      const result = await action();
      // Done: the page reloads its list without the row, so only a refusal needs words here.
      setMessage(result.ok ? "" : result.message);
      setBusy(null);
    });
  }

  if (!rows.length) return <p className="text-sm text-fg-muted">Papperskorgen är tom.</p>;
  return (
    <div className="flex flex-col gap-3">
      {message && (
        <p role="alert" className="rounded-xl border border-warn/40 bg-warn-soft px-4 py-3 text-sm text-warn">
          {message}
        </p>
      )}
      <ul className="flex flex-col divide-y divide-edge rounded-xl border border-edge">
        {rows.map((r) => (
          <li key={r.id} className={`flex items-center gap-3 px-3 py-2.5 ${busy === r.id ? "opacity-50" : ""}`}>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate text-sm font-medium">{r.who}</span>
              <span className="truncate text-xs text-fg-muted">
                {r.when} · {r.status}
              </span>
              <span className="truncate text-xs text-fg-subtle">Borttagen {r.deleted}</span>
            </div>
            {/* The price in its own column, in the middle of the row's height. */}
            <span className="shrink-0 font-num text-sm tabular-nums text-fg-muted">{kr.format(r.price)}</span>
            <button
              type="button"
              onClick={() => run(r.id, () => restoreBooking(r.id))}
              disabled={pending}
              aria-label={`Återställ jobbet för ${r.who}`}
              className={`${button} border-edge-strong hover:bg-fg/5`}
            >
              <RotateCcw size={16} aria-hidden />
              <span className="hidden @xl/main:inline">Återställ</span>
            </button>
            {admin && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(`Ta bort jobbet för ${r.who} för gott?\n\nDet går inte att ångra.`)) run(r.id, () => purgeTrash(r.id));
                }}
                disabled={pending}
                aria-label={`Ta bort jobbet för ${r.who} för gott`}
                className={`${button} border-warn/40 text-warn hover:bg-warn-soft`}
              >
                <Trash2 size={16} aria-hidden />
                <span className="hidden @xl/main:inline">Ta bort</span>
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
