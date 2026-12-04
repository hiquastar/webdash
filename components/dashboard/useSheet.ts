"use client";
// @map Motion for the panels (job details, Ny bokning): slides in when opened, follows the hand when dragged,
// and slides out when closed. A spring drives every move, so a flick keeps its speed and nothing ever jumps.
// Esc closes it too, so every panel that uses this hook gets the same Esc rule.
// Phones: the panel comes from the bottom and is dragged down. PC: it comes from the right and is dragged right.

import { useCallback, useEffect, useLayoutEffect, useRef } from "react";

// Grabbing these never moves the panel: you type in them, or they move by themselves (the time wheel).
const SKIP = "input, select, textarea, [role=spinbutton], [contenteditable=true]";
const STIFF = 420; // spring strength: higher is faster
const DAMP = 0.9; // 1 means no bounce at all, a little lower gives a soft landing
// Rewarding momentum: where would the panel stop if it kept gliding with the hand's speed?
// Same friction as iOS lists (0.998 of the speed kept each ms), so a light flick already counts.
const FRICTION = 0.998;
const project = (speed: number) => (speed * FRICTION) / (1 - FRICTION); // px per ms in, px out
// The open panels, oldest first. Esc closes only the last one, so a panel opened on top of another
// (customer details over a list, say) does not take the one below with it.
const open: object[] = [];

// Gives back the two refs to put on the panel and the backdrop, dismiss() to close with the slide out, and
// close() for after a save. canClose: asked before the X, the backdrop, Esc or a drag closes the panel (a form
// with something typed asks "Stäng utan att spara?"); false keeps it open, a drag springs back.
export function useSheet(onClose: () => void, canClose?: () => boolean) {
  const sheet = useRef<HTMLElement>(null);
  const backdrop = useRef<HTMLButtonElement>(null);
  const closeRef = useRef(onClose);
  const askRef = useRef(canClose);
  useEffect(() => {
    closeRef.current = onClose;
    askRef.current = canClose;
  });
  const api = useRef<{ dismiss: (force: boolean) => void } | null>(null);

  // useLayoutEffect: runs before the first paint, so the panel starts out of sight instead of flashing in place.
  useLayoutEffect(() => {
    const el = sheet.current;
    if (!el) return;
    const wide = window.matchMedia("(min-width: 768px)").matches; // same as Tailwind md
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fill = getComputedStyle(el).backgroundColor;
    const size = () => (wide ? el.offsetWidth : el.offsetHeight);

    let pos = 0; // how far the panel is pushed towards its edge, in px
    let frame = 0; // the running animation, 0 when still
    let leaving = false;

    const draw = (d: number) => {
      pos = d;
      el.style.transform = d ? (wide ? `translate3d(${d}px,0,0)` : `translate3d(0,${d}px,0)`) : "";
      // Pulled the wrong way: fill the gap behind the panel with its own colour.
      el.style.boxShadow = d < 0 ? (wide ? `${-d}px 0 0 0 ${fill}` : `0 ${-d}px 0 0 ${fill}`) : "";
      if (backdrop.current) backdrop.current.style.opacity = String(Math.max(0, Math.min(1, 1 - d / size())));
    };

    // A spring from where the panel is now to "to", starting with the speed of the hand (px per ms).
    const animate = (to: number, speed: number, done?: () => void) => {
      cancelAnimationFrame(frame);
      if (calm) {
        draw(to);
        done?.();
        return;
      }
      const k = STIFF;
      const c = 2 * Math.sqrt(k) * DAMP;
      let x = pos;
      let v = speed * 1000; // px per second
      let then = performance.now();
      const step = (now: number) => {
        const dt = Math.min(0.032, (now - then) / 1000);
        then = now;
        // Four small steps per frame keep the spring steady even when a frame is late.
        for (let i = 0; i < 4; i++) {
          v += ((-k * (x - to) - c * v) * dt) / 4;
          x += (v * dt) / 4;
        }
        const out = done && to > 0 && x >= to - 1; // leaving: finished as soon as it is out of sight
        const still = Math.abs(v) < 4 && Math.abs(x - to) < 0.4;
        if (out || still) {
          frame = 0;
          draw(to);
          el.style.willChange = "";
          done?.();
          return;
        }
        draw(x);
        frame = requestAnimationFrame(step);
      };
      el.style.willChange = "transform";
      frame = requestAnimationFrame(step);
    };

    const dismiss = (speed = 0, force = false) => {
      if (leaving) return;
      // Something typed and the person says no: stay (a dragged panel springs back into place).
      if (!force && askRef.current && !askRef.current()) {
        animate(0, 0);
        return;
      }
      leaving = true;
      animate(size(), Math.max(speed, 0), () => closeRef.current());
    };
    api.current = { dismiss: (force) => dismiss(0, force) };

    // Open: start just outside the screen and spring in.
    draw(size());
    animate(0, 0);

    // ---- Esc ----
    const me = {};
    open.push(me);
    const onKey = (e: KeyboardEvent) => {
      // defaultPrevented: a field already used this Esc (closing the street list, leaving the typed time),
      // so the panel must stay open and keep what was typed.
      if (e.key !== "Escape" || e.defaultPrevented || open[open.length - 1] !== me) return;
      dismiss();
    };
    window.addEventListener("keydown", onKey);

    // ---- Dragging ----
    let mode: "off" | "watch" | "drag" = "off";
    let decided = false; // has the first move picked a direction yet
    let anchor = { x: 0, y: 0, pos: 0 };
    let trail: { t: number; d: number }[] = [];

    // Pull the wrong way: it gives a little, harder the further you go (like iOS).
    const rubber = (x: number) => (1 - 1 / ((x * 0.55) / 60 + 1)) * 60;

    const begin = (x: number, y: number, target: EventTarget | null) => {
      if (leaving || !(target instanceof Element) || target.closest(SKIP)) return;
      mode = "watch";
      decided = false;
      anchor = { x, y, pos };
    };

    // Returns true while the panel follows the hand, so the page knows not to scroll.
    const move = (x: number, y: number, t: number) => {
      if (mode === "off") return false;
      const along = wide ? x - anchor.x : y - anchor.y; // towards the edge the panel leaves through
      const across = wide ? y - anchor.y : x - anchor.x;
      if (mode === "watch") {
        // Phone, content not at the top: this swipe scrolls the content. Keep watching from here,
        // so when the content reaches the top and the finger keeps going, the panel takes over smoothly.
        if (!wide && el.scrollTop > 0) {
          anchor = { x, y, pos };
          return false;
        }
        if (Math.abs(along) < 6 && Math.abs(across) < 6) return false;
        if (!decided && Math.abs(across) > Math.abs(along)) {
          mode = "off"; // sideways first, like the day strip: not ours
          return false;
        }
        decided = true;
        if (along <= 0 && anchor.pos === 0) {
          anchor = { x, y, pos }; // pushing into the panel: let it scroll, start counting from here
          return false;
        }
        // Grab: continue from exactly where the panel is, so it never jumps.
        cancelAnimationFrame(frame);
        frame = 0;
        mode = "drag";
        anchor = { x, y, pos };
        trail = [];
        window.getSelection()?.removeAllRanges();
        document.body.style.userSelect = "none";
        el.style.willChange = "transform";
      }
      const raw = anchor.pos + (wide ? x - anchor.x : y - anchor.y);
      draw(raw >= 0 ? raw : -rubber(-raw));
      trail.push({ t, d: raw });
      while (trail.length > 2 && t - trail[0].t > 80) trail.shift();
      return true;
    };

    const end = (t: number) => {
      const was = mode;
      mode = "off";
      document.body.style.userSelect = "";
      if (was !== "drag") return;
      // Speed of the hand over the last 80 ms. Zero if it rested before letting go.
      const first = trail[0];
      const last = trail[trail.length - 1];
      const speed = first && last && last.t > first.t && t - last.t < 80 ? (last.d - first.d) / (last.t - first.t) : 0;
      // Where the panel would end up if it kept gliding: past the middle closes it.
      if (pos + project(speed) > size() / 2) dismiss(speed);
      else animate(0, speed);
      // A drag that started on a button must not also press it.
      const swallow = (e: Event) => {
        e.stopPropagation();
        e.preventDefault();
      };
      window.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", swallow, true), 350);
    };

    // Fingers: touch events, so we can stop the page from scrolling while the panel follows.
    const onTouchStart = (e: TouchEvent) => begin(e.touches[0].clientX, e.touches[0].clientY, e.target);
    const onTouchMove = (e: TouchEvent) => {
      if (move(e.touches[0].clientX, e.touches[0].clientY, e.timeStamp) && e.cancelable) e.preventDefault();
    };
    const onTouchEnd = (e: TouchEvent) => end(e.timeStamp);
    // Mouse: followed on the whole window, so a fast drag never loses the panel.
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== "touch" && e.button === 0) begin(e.clientX, e.clientY, e.target);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "touch") move(e.clientX, e.clientY, e.timeStamp);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType !== "touch") end(e.timeStamp);
    };

    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", onTouchEnd);
    el.addEventListener("touchcancel", onTouchEnd);
    el.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    return () => {
      cancelAnimationFrame(frame);
      api.current = null;
      open.splice(open.indexOf(me), 1);
      window.removeEventListener("keydown", onKey);
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchEnd);
      el.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      document.body.style.userSelect = "";
    };
  }, []);

  // Close with the slide-out animation: dismiss for the X and the backdrop (asks canClose first),
  // close after a save (nothing is lost, so no question).
  const dismiss = useCallback(() => {
    if (api.current) api.current.dismiss(false);
    else closeRef.current();
  }, []);
  const close = useCallback(() => {
    if (api.current) api.current.dismiss(true);
    else closeRef.current();
  }, []);
  return { sheet, backdrop, dismiss, close };
}