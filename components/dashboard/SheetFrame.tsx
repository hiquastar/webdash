"use client";
// @map The frame of every panel: a dark backdrop, then a sheet from the bottom on a phone (with its handle) and a
// panel on the right on PC. Used by the job details (JobSheet), Ny bokning, a customer on a phone (KundBrowser)
// and Konto's edit panel. The motion and the close rules come from useSheet, called by each panel itself
// (each has its own "Stäng utan att spara?" question); this file is only how the frame looks.

import type { ReactNode, RefObject } from "react";
import { X } from "lucide-react";
import { useScrollLock } from "@/components/dashboard/useScrollLock";

type Props = {
  labelledBy: string; // the id of the panel's title, for screen readers
  sheet: RefObject<HTMLElement | null>; // from useSheet
  backdrop: RefObject<HTMLButtonElement | null>; // from useSheet
  onDismiss: () => void; // useSheet's dismiss: a tap on the backdrop
  width?: string; // the panel's width on PC
  children: ReactNode;
};

export default function SheetFrame({ labelledBy, sheet, backdrop, onDismiss, width = "md:w-[440px]", children }: Props) {
  // The page behind stays still while the panel is open.
  useScrollLock();
  return (
    <div className="fixed inset-0 z-40">
      {/* Dark backdrop: a tap outside closes the panel. */}
      <button ref={backdrop} type="button" aria-label="Stäng" tabIndex={-1} onClick={onDismiss} className="absolute inset-0 touch-none bg-black/50" />
      <section
        ref={sheet}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        // md: the same width rule as useSheet's motion (from the right on PC), so the look and the slide agree.
        className={`absolute inset-x-0 bottom-0 flex max-h-[90dvh] flex-col gap-5 overflow-y-auto overscroll-contain rounded-t-3xl border-t border-edge bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:inset-y-0 md:right-0 md:left-auto md:max-h-none md:rounded-none md:border-t-0 md:border-l md:p-7 ${width}`}
      >
        <span aria-hidden className="mx-auto h-1.5 w-10 shrink-0 rounded-full bg-edge-strong md:hidden" />
        {children}
      </section>
    </div>
  );
}

// The round X in a panel's top right corner. ref: for the panels that put the keyboard on it first.
export function CloseButton({ onClick, ref }: { onClick: () => void; ref?: RefObject<HTMLButtonElement | null> }) {
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      aria-label="Stäng"
      className="flex size-11 shrink-0 items-center justify-center rounded-full border border-edge hover:bg-raised"
    >
      <X size={20} aria-hidden />
    </button>
  );
}
