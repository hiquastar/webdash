"use client";
// @map Time picker like the iPhone alarm: two endless wheels that curve in 3D.
// Drag or flick and it rolls, then snaps to a number. Tap a number and the keyboard opens, so you can type the time instead.

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { HOURS, MINUTES, pad } from "@/lib/when";

const ROW = 44; // height of one number in px
// Rewarding momentum: a flicked wheel keeps the speed of your finger and slows down by itself, like iOS.
const FRICTION = 0.996; // how much speed is kept each ms (iOS lists use 0.998, pickers stop a bit sooner)
const COAST = FRICTION / (1 - FRICTION); // 249 ms: a flick of speed v rolls v * COAST rows further
const NUDGE = 90; // ms: how quickly a tap, a key or a mouse wheel click settles

type Props = { hour: number; minute: number; onChange: (hour: number, minute: number) => void };

export default function TimeWheel({ hour, minute, onChange }: Props) {
  const [typing, setTyping] = useState<null | "hour" | "minute">(null);

  return (
    <div className="relative h-[176px] overflow-hidden rounded-2xl border border-edge-strong bg-canvas">
      {/* The band in the middle marks the chosen row */}
      <div aria-hidden className="absolute inset-x-2.5 top-[66px] h-11 rounded-[10px] bg-raised" />
      {typing ? (
        <TypeTime
          hour={hour}
          minute={minute}
          focus={typing}
          onDone={(h, m) => {
            setTyping(null);
            onChange(h, m);
          }}
        />
      ) : (
        <>
          {/* Each wheel fills its half of the box, so a swipe anywhere in the box turns a wheel. */}
          <div className="absolute inset-0 grid grid-cols-2">
            <Wheel side="left" label="Timme" values={HOURS} value={hour} onPick={(h) => onChange(h, minute)} onTap={(h) => { if (h !== hour) onChange(h, minute); setTyping("hour"); }} />
            <Wheel side="right" label="Minut" values={MINUTES} value={minute} onPick={(m) => onChange(hour, m)} onTap={(m) => { if (m !== minute) onChange(hour, m); setTyping("minute"); }} />
          </div>
          <span aria-hidden className="pointer-events-none absolute top-[66px] left-1/2 flex h-11 -translate-x-1/2 items-center text-2xl font-extrabold text-fg-muted">
            :
          </span>
        </>
      )}
    </div>
  );
}

type WheelProps = { side: "left" | "right"; label: string; values: number[]; value: number; onPick: (v: number) => void; onTap: (v: number) => void };

// One wheel. We move it ourselves (drag, flick, mouse wheel, keys) instead of letting the browser scroll it,
// so every swipe behaves the same on every phone and PC.
// pos is a position in rows: 10 means "10" sits in the band, 10.5 means halfway between 10 and 11.
function Wheel({ side, label, values, value, onPick, onTap }: WheelProps) {
  const n = values.length;
  const wrap = (i: number) => ((i % n) + n) % n; // 25 hours round to 1, -1 rounds to 23
  const [pos, setPos] = useState(() => values.indexOf(value));
  const ref = useRef<HTMLDivElement>(null);
  // Refs hold the live numbers during a swipe, without waiting for React to draw.
  const posRef = useRef(pos);
  const frame = useRef(0); // the running animation, 0 when still
  const goal = useRef(0); // where the running animation will stop
  const tick = useRef({ row: pos, at: 0 }); // last number that passed the band, and when we buzzed
  const idle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const drag = useRef<null | { y0: number; p0: number; moved: boolean; trail: { t: number; p: number }[] }>(null);
  const live = useRef({ values, value, onPick });
  useEffect(() => {
    live.current = { values, value, onPick };
  });

  // All the moving parts. useMemo with no inputs: made once, they only read refs.
  const wheel = useMemo(() => {
    const size = () => live.current.values.length;
    const place = (p: number) => {
      // A tiny tick each time a new number passes the band, like the iPhone picker.
      // Only phones that allow it (Android). Others ignore it.
      const row = Math.round(p);
      const now = performance.now();
      if (row !== tick.current.row && now - tick.current.at > 35) {
        navigator.vibrate?.(3);
        tick.current.at = now;
      }
      tick.current.row = row;
      posRef.current = p;
      setPos(p);
    };
    // Roll to a whole row and slow down smoothly on the way (exponential decay, the curve iOS uses).
    // tau decides the feel: COAST after a flick, so the start speed equals the finger's speed. NUDGE for small moves.
    // pick=false when the change came from outside.
    const glideTo = (to: number, tau = NUDGE, pick = true) => {
      cancelAnimationFrame(frame.current);
      const from = posRef.current;
      const dist = to - from;
      const start = performance.now();
      goal.current = to;
      let told = !pick;
      const report = () => {
        told = true;
        const k = size();
        const v = live.current.values[((to % k) + k) % k];
        if (v !== live.current.value) live.current.onPick(v);
      };
      const step = (now: number) => {
        const left = dist * Math.exp(-(now - start) / tau); // rows still to go
        // The number is certain once the band is within half a row: tell the form right away.
        if (!told && Math.abs(left) < 0.5) report();
        if (Math.abs(left) < 0.01) {
          frame.current = 0;
          const k = size();
          place(((to % k) + k) % k); // same picture, smaller number
          if (!told) report();
          return;
        }
        place(to - left);
        frame.current = requestAnimationFrame(step);
      };
      frame.current = requestAnimationFrame(step);
    };
    const stop = () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      clearTimeout(idle.current);
    };
    // Where the wheel is heading: the running animation's end, or the nearest row.
    const aim = () => (frame.current ? goal.current : Math.round(posRef.current));
    return { place, glideTo, stop, aim };
  }, []);

  // Clean up timers when the wheel leaves the screen.
  useEffect(() => () => wheel.stop(), [wheel]);

  // The value changed from outside (typed, or another job opened): roll the short way round to it.
  useEffect(() => {
    if (drag.current || frame.current) return;
    const now = Math.round(posRef.current);
    let diff = values.indexOf(value) - ((now % n) + n) % n;
    if (diff === 0) return;
    if (diff > n / 2) diff -= n;
    if (diff < -n / 2) diff += n;
    wheel.glideTo(now + diff, NUDGE, false);
  }, [value, values, n, wheel]);

  // Mouse wheel and trackpad. Added by hand because React cannot stop the page from scrolling here.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const notch = e.deltaMode === 1 || Math.abs(e.deltaY) >= 40;
      if (notch) {
        // A mouse wheel click: exactly one row per click.
        wheel.glideTo(wheel.aim() + Math.sign(e.deltaY));
        return;
      }
      // Trackpad: follow the fingers, and snap a moment after they stop.
      wheel.stop();
      wheel.place(posRef.current + e.deltaY / ROW);
      idle.current = setTimeout(() => wheel.glideTo(Math.round(posRef.current)), 120);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [wheel]);

  function onPointerDown(e: PointerEvent) {
    wheel.stop();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { y0: e.clientY, p0: posRef.current, moved: false, trail: [{ t: e.timeStamp, p: posRef.current }] };
  }

  function onPointerMove(e: PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const dy = e.clientY - d.y0;
    if (Math.abs(dy) > 4) d.moved = true;
    // Finger down means earlier numbers come into the band.
    const p = d.p0 - dy / ROW;
    wheel.place(p);
    d.trail.push({ t: e.timeStamp, p });
    while (d.trail.length > 2 && e.timeStamp - d.trail[0].t > 100) d.trail.shift();
  }

  function onPointerUp(e: PointerEvent) {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (!d.moved) {
      // A tap. On the band: open the keyboard. Above or below: roll to that number.
      const box = e.currentTarget.getBoundingClientRect();
      const rows = Math.round((e.clientY - (box.top + box.height / 2)) / ROW);
      const here = Math.round(posRef.current);
      if (rows === 0) onTap(values[wrap(here)]);
      else wheel.glideTo(here + rows);
      return;
    }
    // A flick: the wheel keeps your speed and coasts, the harder the flick the further it rolls.
    const first = d.trail[0];
    const last = d.trail[d.trail.length - 1];
    // If the finger rested before letting go, there is no flick.
    const resting = e.timeStamp - last.t > 80;
    const speed = !resting && last.t > first.t ? (last.p - first.p) / (last.t - first.t) : 0; // rows per ms
    // Where the wheel would stop on its own, rounded to a whole row. At most one full turn.
    const throwRows = Math.max(-n, Math.min(n, speed * COAST));
    wheel.glideTo(Math.round(posRef.current + throwRows), COAST);
  }

  // Arrow keys move one step, Enter opens the keyboard field.
  function onKeyDown(e: KeyboardEvent) {
    if (e.key === "ArrowDown") { e.preventDefault(); wheel.glideTo(wheel.aim() + 1); }
    if (e.key === "ArrowUp") { e.preventDefault(); wheel.glideTo(wheel.aim() - 1); }
    if (e.key === "Enter") { e.preventDefault(); onTap(value); }
  }

  // Draw 4 numbers above and 4 below the band. Each is tilted and faded by its distance from the band.
  const centre = Math.round(pos);
  return (
    <div
      ref={ref}
      role="spinbutton"
      aria-label={`${label}, tryck för att skriva`}
      aria-valuenow={value}
      aria-valuetext={pad(value)}
      aria-valuemin={values[0]}
      aria-valuemax={values[n - 1]}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={onKeyDown}
      className="relative h-full cursor-grab touch-none select-none outline-none [perspective:600px] rounded-xl focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset active:cursor-grabbing"
    >
      {Array.from({ length: 9 }, (_, j) => {
        const i = centre - 4 + j;
        const d = i - pos; // rows away from the band
        return (
          <span
            key={i}
            aria-hidden
            style={{
              transform: `translateY(${d * ROW}px) rotateX(${Math.max(-75, Math.min(75, -d * 20))}deg)`,
              opacity: Math.max(0.12, 1 - Math.abs(d) * 0.3),
            }}
            className={`pointer-events-none absolute inset-x-0 top-[66px] flex h-11 items-center tabular-nums [backface-visibility:hidden] ${
              side === "left" ? "justify-end pr-3" : "justify-start pl-3"
            } ${i === centre ? "text-2xl font-extrabold text-fg" : "text-xl font-semibold text-fg-muted"}`}
          >
            <span className="w-[72px] text-center">{pad(values[wrap(i)])}</span>
          </span>
        );
      })}
    </div>
  );
}

// Typing mode: two number fields. Two digits in the hour field jump to the minutes by themselves.
function TypeTime({ hour, minute, focus, onDone }: { hour: number; minute: number; focus: "hour" | "minute"; onDone: (h: number, m: number) => void }) {
  const [h, setH] = useState(pad(hour));
  const [m, setM] = useState(pad(minute));
  const hourRef = useRef<HTMLInputElement>(null);
  const minuteRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const field = focus === "hour" ? hourRef.current : minuteRef.current;
    field?.focus();
    field?.select();
  }, [focus]);

  // Never accept 25:70: numbers outside the range are pulled back inside it.
  const commit = () => {
    const hh = Math.min(23, Math.max(0, Number.parseInt(h, 10) || 0));
    const mm = Math.min(59, Math.max(0, Number.parseInt(m, 10) || 0));
    onDone(hh, mm);
  };

  const digits = (v: string) => v.replace(/\D/g, "").slice(0, 2);
  const field =
    "h-16 w-[72px] rounded-xl border-2 border-accent bg-surface text-center text-4xl font-extrabold tabular-nums outline-none focus:bg-raised";

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === "Enter") { e.preventDefault(); commit(); }
    if (e.key === "Escape") { e.preventDefault(); onDone(hour, minute); }
  }

  return (
    <div
      ref={boxRef}
      // Tapping outside both fields means "done".
      onBlur={(e) => !boxRef.current?.contains(e.relatedTarget as Node) && commit()}
      className="absolute inset-0 flex flex-col items-center justify-center gap-3"
    >
      <div className="flex items-center gap-3">
        <input
          ref={hourRef}
          inputMode="numeric"
          aria-label="Timme"
          value={h}
          onChange={(e) => {
            const v = digits(e.target.value);
            setH(v);
            if (v.length === 2) {
              minuteRef.current?.focus();
              minuteRef.current?.select();
            }
          }}
          onKeyDown={onKeyDown}
          className={field}
        />
        <span aria-hidden className="text-3xl font-extrabold text-fg-muted">:</span>
        <input
          ref={minuteRef}
          inputMode="numeric"
          aria-label="Minut"
          value={m}
          onChange={(e) => setM(digits(e.target.value))}
          onKeyDown={onKeyDown}
          className={field}
        />
      </div>
      <button type="button" onClick={commit} className="h-10 rounded-full bg-accent px-6 font-extrabold text-on-accent">
        Klar
      </button>
    </div>
  );
}