"use client";
// @map Status button. Each tap moves the job to the next status: Bokad, Pågår, Klar, Bokad...
// Used on Jobb (JobList), in a job's details (JobSheet) and in Idag on Översikt (TodayList).
// Fast: every tap changes the tag at once, and only the status you stop on is saved (one save, one reload of the
// dashboard), 0.7 s after the last tap. A double tap (two taps within 0.35 s) counts as one.

import { useEffect, useRef, useState, useTransition } from "react";
import { updateBookingStatus } from "@/app/dashboard/actions";
import { NEXT, STATUS, isStatus, type Status } from "@/lib/status";

const DOUBLE_TAP_MS = 350; // two taps closer than this are one: a bouncing thumb must not turn Bokad into Klar
const SAVE_AFTER_MS = 700; // the status is saved when the taps have stopped this long

// next: today's next job (Idag on Översikt). While it is only booked it says "Nästa" in orange instead of "Bokad".
type Props = { id: string; status: string; name: string; next?: boolean };

export default function StatusButton({ id, status, name, next: isNext = false }: Props) {
  // The real status from the database (the prop).
  const fromProps: Status = isStatus(status) ? status : "confirmed";
  // What the taps chose, shown until the page brings it back as the prop. null: show the prop.
  const [picked, setPicked] = useState<Status | null>(null);
  // A save is waiting for the taps to stop, or on its way.
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [, startTransition] = useTransition();
  // A new prop: ours arrived, or someone else changed the job while we are not saving (then theirs is newer).
  // Set while drawing (the React way to follow a prop), no effect needed.
  const [seenProp, setSeenProp] = useState(fromProps);
  if (fromProps !== seenProp) {
    setSeenProp(fromProps);
    if (fromProps === picked || !busy) setPicked(null);
  }
  const shown = picked ?? fromProps;
  const next = NEXT[shown];
  const tag = shown === "confirmed" && isNext ? { label: "Nästa", className: "gem gem-amber" } : STATUS[shown];

  const lastTap = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const waiting = useRef<Status | null>(null); // the status the timer will save

  function save(s: Status) {
    timer.current = null;
    waiting.current = null;
    // Tapped all the way round, back to what the database has: nothing to save (and no reload of the dashboard).
    if (s === fromProps) {
      setPicked(null);
      setBusy(false);
      return;
    }
    startTransition(async () => {
      // No answer at all (no signal): the same as a refused save, the tag goes back.
      const result = await updateBookingStatus(id, s).catch(() => ({ ok: false, message: "Kunde inte spara. Kolla nätet och försök igen." }));
      if (!result.ok) {
        setPicked(null); // back to what the database has
        setError(result.message);
      } else if (result.message.includes("men:")) {
        setError(result.message); // saved, but the next abonnemang visit could not be booked: say so
      }
      if (!timer.current) setBusy(false); // more taps came meanwhile: their save is still waiting
    });
  }

  function tap() {
    const now = Date.now();
    if (now - lastTap.current < DOUBLE_TAP_MS) return;
    lastTap.current = now;
    setError("");
    setPicked(next);
    setBusy(true);
    waiting.current = next;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => save(next), SAVE_AFTER_MS);
  }

  // The button goes away before its save (the job card closed, another page): save at once, nothing is lost.
  useEffect(() => {
    const t = timer;
    const w = waiting;
    return () => {
      if (t.current && w.current) {
        clearTimeout(t.current);
        void updateBookingStatus(id, w.current);
      }
    };
  }, [id]);

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={tap}
        aria-busy={busy}
        aria-label={`${name}: ${tag.label}. Tryck för ${STATUS[next].label}`}
        // The button is the 44px tap area (easy to hit on a phone); the tag inside has the same size as every other tag.
        className="press inline-flex min-h-11 items-center justify-center"
      >
        <span className={tag.className}>{tag.label}</span>
      </button>
      {error && <span role="alert" className="text-xs text-warn">{error}</span>}
    </div>
  );
}
