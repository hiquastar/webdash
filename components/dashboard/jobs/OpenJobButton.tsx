"use client";
// @map "Öppna jobbet" on a job's card in the Ändringslogg (app/dashboard/logg/page.tsx): opens that job's card right
// there (useOpenJob), to see it as it is now or change it.

import { useOpenJob } from "@/components/dashboard/jobs/useOpenJob";

// version: the newest log line of the job, so after a change in the card (a new line) the job is read again.
export default function OpenJobButton({ id, today, version }: { id: string; today: string; version: number }) {
  const { open, sheet } = useOpenJob(today, version);
  return (
    <>
      <button type="button" onClick={() => open(id)} className="font-semibold text-accent hover:underline">
        Öppna jobbet
      </button>
      {sheet}
    </>
  );
}
