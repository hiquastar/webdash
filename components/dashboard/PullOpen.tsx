"use client";
// @map Open and close a part by its handle: tap or click it, or pull it (down opens, up closes) with a finger or the
// mouse. The height moves with a spring. Used by the phone calendar on Jobb (one week or the whole month) and
// Prislista on Inställningar (one tab or all of them).

import { useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { ChevronDown } from "lucide-react";

export function usePullOpen() {
  const [open, setOpen] = useState(false);
  // Open and close with a spring: remember the height before, animate to the height after.
  const box = useRef<HTMLDivElement>(null);
  const from = useRef<number | null>(null);
  const toggle = (to: boolean) => {
    if (to === open) return;
    from.current = box.current?.offsetHeight ?? null;
    setOpen(to);
  };
  useLayoutEffect(() => {
    const b = box.current;
    const start = from.current;
    if (!b || start === null) return;
    from.current = null;
    const end = b.scrollHeight;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    b.style.transition = "none";
    b.style.height = `${start}px`;
    void b.offsetHeight;
    b.style.transition = "height 450ms var(--spring)";
    b.style.height = `${end}px`;
    // Only the box's own height: a button inside ending its colour change (.press) bubbles up here too, and would
    // end the opening before it is done (the box jumped to its end height).
    const done = (e: TransitionEvent) => {
      if (e.target !== b || e.propertyName !== "height") return;
      b.removeEventListener("transitionend", done);
      b.style.height = ""; // back to its natural height
      b.style.transition = "";
    };
    b.addEventListener("transitionend", done);
  }, [open]);

  // Pull the handle: down opens, up closes. A tap, a click, Enter or Space toggles: all of those arrive as a
  // click, also from a screen reader or voice control, which send no pointer moves at all.
  const pull = useRef<number | null>(null);
  const pulled = useRef(false); // the click that follows a pull is not a second toggle
  const handle = {
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      pull.current = e.clientY;
      pulled.current = false;
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerUp: (e: PointerEvent<HTMLButtonElement>) => {
      if (pull.current === null) return;
      const dy = e.clientY - pull.current;
      pull.current = null;
      if (Math.abs(dy) <= 12) return; // a tap: the click does it
      pulled.current = true;
      toggle(dy > 0);
    },
    onClick: () => {
      if (pulled.current) pulled.current = false;
      else toggle(!open);
    },
  };
  return { open, toggle, box, handle };
}

// The handle itself: a grip bar, and an arrow that turns (on a computer it says "click me").
// With text (Prislista): a button with words and the arrow on a thin line, clear on a phone and a computer alike.
export function PullHandle({
  open,
  label,
  handle,
  text,
}: {
  open: boolean;
  label: string;
  handle: ReturnType<typeof usePullOpen>["handle"];
  text?: string;
}) {
  if (text)
    return (
      <button type="button" {...handle} aria-expanded={open} className="group flex w-full touch-none items-center gap-3">
        <span aria-hidden className="h-px flex-1 bg-edge" />
        <span className="press flex h-9 items-center gap-1.5 rounded-full border border-edge-strong px-4 text-sm font-semibold text-fg-muted group-hover:bg-fg/5">
          {text}
          <ChevronDown size={16} aria-hidden className={`transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`} />
        </span>
        <span aria-hidden className="h-px flex-1 bg-edge" />
      </button>
    );
  return (
    <button type="button" {...handle} aria-expanded={open} aria-label={label} className="flex h-7 w-full touch-none items-center justify-center gap-2">
      <span aria-hidden className="h-[5px] w-10 rounded-full bg-edge-strong" />
      <ChevronDown
        size={16}
        aria-hidden
        className={`hidden text-fg-subtle transition-transform motion-reduce:transition-none md:block ${open ? "rotate-180" : ""}`}
      />
    </button>
  );
}
