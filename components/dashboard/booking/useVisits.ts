"use client";
// @map Asks the server, a moment after you stop choosing, where an abonnemang's next visits would land
// (every interval, moved to a free time if another job is there). Shown as Prognos in Ny bokning.

import { useEffect, useState } from "react";
import { previewVisits } from "@/app/dashboard/actions";

export type Visit = { startsAt: string; clash?: string }; // clash: the time of the job it was moved away from

export function useVisits(startsAt: string, weeks: number, season: string, on: boolean) {
  // What the answer is for, so an answer for an older choice is never shown.
  const key = on ? `${startsAt}|${weeks}|${season}` : "";
  const [result, setResult] = useState<{ for: string; visits: Visit[]; error: string }>({ for: "", visits: [], error: "" });

  useEffect(() => {
    if (!key) return;
    let alive = true;
    // Wait 400 ms: while the wheel is still turning there is no point in asking.
    const timer = setTimeout(async () => {
      const answer = await previewVisits(startsAt, weeks, season).catch(() => ({ error: "Kunde inte räkna fram besöken." }));
      if (!alive) return; // a newer choice was made meanwhile
      setResult("error" in answer ? { for: key, visits: [], error: answer.error } : { for: key, visits: answer.visits, error: "" });
    }, 400);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [key, startsAt, weeks, season]);

  const fresh = result.for === key;
  return { visits: fresh ? result.visits : [], error: fresh ? result.error : "" };
}
