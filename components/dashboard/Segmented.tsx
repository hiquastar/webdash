"use client";
// @map A row (or column) of choices with ONE highlight that slides to the chosen one, like iOS.
// Mark each choice with data-seg. The chosen one is the one with aria-current="page" or aria-pressed="true".

import { useCallback, useEffect, useLayoutEffect, useRef, type ReactNode } from "react";

type Props = {
  children: ReactNode;
  label: string; // read by screen readers
  pill: string; // the look of the highlight, e.g. "rounded-full bg-fg"
  className?: string; // must make the box positioned (relative or sticky), the highlight is placed inside it
  nav?: boolean; // true: a <nav> (links to pages), false: a group of buttons
  value: string; // which choice is chosen now. The highlight only moves (and measures) when this changes.
};

export default function Segmented({ children, label, pill, className = "", nav = false, value }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLSpanElement>(null);

  // Put the highlight under the chosen choice. CSS (.pill) animates the move with a spring.
  // animate=false: jump straight there (the very first time, and when the size changes).
  const place = useCallback((animate: boolean) => {
    const el = box.current;
    const p = mark.current;
    if (!el || !p) return;
    const on = el.querySelector<HTMLElement>('[data-seg][aria-current="page"], [data-seg][aria-pressed="true"]');
    if (!on) {
      p.style.opacity = "0";
      return;
    }
    if (!animate) p.style.transition = "none";
    p.style.opacity = "1";
    p.style.width = `${on.offsetWidth}px`;
    p.style.height = `${on.offsetHeight}px`;
    p.style.transform = `translate(${on.offsetLeft}px, ${on.offsetTop}px)`;
    if (!animate) {
      void p.offsetWidth; // let the browser apply the jump before animations are turned back on
      p.style.transition = "";
    }
  }, []);

  // When the choice changes: slide to it (jump the very first time).
  // Only then, not on every draw: measuring makes the browser stop and lay out the page, which costs time.
  const ready = useRef(false);
  useLayoutEffect(() => {
    place(ready.current);
    ready.current = true;
  }, [value, place]);

  // When the window changes size, jump to the new spot (no slide).
  // A window listener, not a ResizeObserver: the box also changes size when a choice opens or folds,
  // and that move must slide, not jump.
  useEffect(() => {
    const onResize = () => place(false);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [place]);

  const highlight = <span ref={mark} aria-hidden className={`pill pointer-events-none absolute top-0 left-0 opacity-0 ${pill}`} />;
  return nav ? (
    <nav ref={box} aria-label={label} className={className}>
      {highlight}
      {children}
    </nav>
  ) : (
    <div ref={box} role="group" aria-label={label} className={className}>
      {highlight}
      {children}
    </div>
  );
}