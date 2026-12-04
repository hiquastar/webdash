"use client";
// @map Opens one job's card (the same JobSheet as on Jobb) from anywhere: a line in a customer's Historik
// (KundDetail) and a card in the Ändringslogg (OpenJobButton). Gives back open(id) and the sheet to put in the page.

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import JobSheet from "@/components/dashboard/jobs/JobSheet";
import { loadJob } from "@/app/dashboard/actions";
import type { Booking } from "@/lib/jobs";

// version: anything that changes when the page brings new data (the customer, the newest log line ...), so the
// job is read again after a change saved in its card and the card shows what was just saved.
export function useOpenJob(today: string, version: unknown) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [job, setJob] = useState<Booking | null>(null);
  useEffect(() => {
    if (!openId) return;
    let alive = true;
    loadJob(openId)
      .then((found) => {
        if (!alive) return;
        if (found) setJob(found);
        else setOpenId(null); // gone (deleted meanwhile): nothing to show
      })
      .catch(() => alive && setOpenId(null));
    return () => {
      alive = false;
    };
  }, [openId, version]);
  const close = () => {
    setOpenId(null);
    setJob(null);
  };
  // On top of everything (also over the customer sheet on a phone): a portal to the dashboard's root (.app). A sheet
  // around the caller may move with a transform and would otherwise hold a fixed card inside itself; .app, not
  // <body>, since the theme's colours are set on .app.
  const sheet =
    job && job.id === openId
      ? createPortal(<JobSheet job={job} today={today} onClose={close} />, document.querySelector(".app") ?? document.body)
      : null;
  return { open: setOpenId, sheet };
}
