"use client";
// @map Asks the server, a moment after you stop choosing, if the picked time is within 30 minutes of another job.

import { useEffect, useRef, useState } from "react";
import { checkSlot } from "@/app/dashboard/actions";

export function useClash(startsAt: string, exceptId?: string) {
  const [result, setResult] = useState<{ for: string; clash: string | null }>({ for: "", clash: null });
  const latest = useRef(startsAt);

  useEffect(() => {
    latest.current = startsAt;
    if (!startsAt) return; // nothing picked yet, nothing to ask
    // Wait 300 ms: while the wheel is still turning there is no point in asking.
    const timer = setTimeout(async () => {
      // No network: say "no clash" so the save button does not stay grey forever. The server checks again on save.
      const { clash } = await checkSlot(startsAt, exceptId).catch(() => ({ clash: null }));
      // Only keep the answer if the user has not picked another time meanwhile.
      if (latest.current === startsAt) setResult({ for: startsAt, clash });
    }, 300);
    return () => clearTimeout(timer);
  }, [startsAt, exceptId]);

  return {
    clash: result.for === startsAt ? result.clash : null,
    checking: !!startsAt && result.for !== startsAt, // the answer for this exact time has not arrived yet
  };
}