"use client";
// @map Swipe sideways to go back or forward (a week, a month, a day).
// The content follows the finger. Let go: a flick or a long pull slides it away and the next one slides in
// with the same spring as the rest of the app. A short pull springs back. Up and down still scroll the page.

import { useEffect, useRef } from "react";

const FRICTION = 0.998; // same as iOS lists and our panels: how far a flick would glide on its own
const SKIP = "input, select, textarea, [role=spinbutton]";

type Options = { onPrev: () => void; onNext: () => void };

export function useSwipe<T extends HTMLElement>({ onPrev, onNext }: Options) {
  const ref = useRef<T>(null);
  const live = useRef({ onPrev, onNext });
  useEffect(() => {
    live.current = { onPrev, onNext };
  });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let start: null | { x: number; y: number; id: number } = null;
    let mode: "watch" | "drag" | "off" = "off";
    let dx = 0;
    let trail: { t: number; x: number }[] = [];
    let busy = false;

    const put = (x: number, how: string) => {
      el.style.transition = how;
      el.style.transform = x ? `translate3d(${x}px,0,0)` : "";
      el.style.opacity = String(1 - Math.min(0.5, Math.abs(x) / el.offsetWidth));
    };

    // Slide out to one side, change the content, slide the new content in from the other side.
    const go = (dir: -1 | 1) => {
      busy = true;
      const w = el.offsetWidth;
      if (calm) {
        put(0, "none");
        (dir < 0 ? live.current.onPrev : live.current.onNext)();
        busy = false;
        return;
      }
      put(-dir * w, "transform 170ms ease-in, opacity 170ms ease-in");
      setTimeout(() => {
        (dir < 0 ? live.current.onPrev : live.current.onNext)();
        put(dir * w * 0.35, "none");
        void el.offsetWidth; // apply the jump before the slide in starts
        put(0, "transform 450ms var(--spring), opacity 250ms ease-out");
        busy = false;
      }, 170);
    };

    const down = (e: PointerEvent) => {
      if (busy || !e.isPrimary || (e.pointerType === "mouse" && e.button !== 0)) return;
      if (e.target instanceof Element && e.target.closest(SKIP)) return;
      start = { x: e.clientX, y: e.clientY, id: e.pointerId };
      mode = "watch";
      dx = 0;
      trail = [{ t: e.timeStamp, x: 0 }];
    };

    const move = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id || mode === "off") return;
      const x = e.clientX - start.x;
      const y = e.clientY - start.y;
      if (mode === "watch") {
        if (Math.abs(x) < 8 && Math.abs(y) < 8) return;
        // Mostly up or down: that is page scrolling, not ours.
        if (Math.abs(x) < Math.abs(y) * 1.2) {
          mode = "off";
          return;
        }
        mode = "drag";
        el.setPointerCapture(e.pointerId);
        document.body.style.userSelect = "none";
      }
      dx = x;
      put(dx, "none");
      trail.push({ t: e.timeStamp, x });
      while (trail.length > 2 && e.timeStamp - trail[0].t > 80) trail.shift();
    };

    const up = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id) return;
      const was = mode;
      start = null;
      mode = "off";
      document.body.style.userSelect = "";
      if (was !== "drag") return;
      const first = trail[0];
      const last = trail[trail.length - 1];
      const speed = last.t > first.t && e.timeStamp - last.t < 80 ? (last.x - first.x) / (last.t - first.t) : 0;
      // Where it would end up if it kept gliding. Past half the width: change.
      const glide = dx + (speed * FRICTION) / (1 - FRICTION);
      const half = el.offsetWidth / 2;
      if (glide > half) go(-1);
      else if (glide < -half) go(1);
      else put(0, "transform 450ms var(--spring), opacity 250ms ease-out");
      // The finger was dragging, so the button under it must not also be pressed.
      const swallow = (ev: Event) => {
        ev.stopPropagation();
        ev.preventDefault();
      };
      window.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", swallow, true), 350);
    };

    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      document.body.style.userSelect = "";
    };
  }, []);

  return ref;
}
