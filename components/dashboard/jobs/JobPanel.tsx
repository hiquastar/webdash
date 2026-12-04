"use client";
// @map Job list plus the detail sheet. Remembers which job is open, so the list itself can stay simple.

import { useCallback, useState } from "react";
import { createPortal } from "react-dom";
import JobList from "@/components/dashboard/jobs/JobList";
import JobSheet from "@/components/dashboard/jobs/JobSheet";
import type { Booking, Group } from "@/lib/jobs";

// all: every job before the filters (Jobb's status chips), to find the open one in. Without it, the groups.
export default function JobPanel({ groups, all, today }: { groups: Group[]; all?: Booking[]; today: string }) {
  const [openId, setOpenId] = useState<string | null>(null);
  // Look the job up on every render, so the sheet shows fresh data after a change. In all the jobs, not only the
  // filtered ones: a status tap under the "Bokade" chip must not take the open card away mid-task.
  const open = openId ? (all ?? groups.flatMap((g) => g.jobs)).find((b) => b.id === openId) : undefined;
  // The open job is gone (deleted, or another month): forget it, or the sheet would pop up again later.
  if (openId && !open) setOpenId(null);
  const close = useCallback(() => setOpenId(null), []);

  return (
    <>
      <JobList groups={groups} today={today} onOpen={setOpenId} />
      {/* Outside the list (in .app, which holds the theme colours, as useOpenJob does): the list can be swiped
          to the next day, and a drag on the card must not swipe it too (nor move the card into the list). */}
      {open && createPortal(<JobSheet job={open} today={today} onClose={close} />, document.querySelector(".app") ?? document.body)}
    </>
  );
}
