"use client";
// @map Abonnemang on Inställningar: the plans (Guld, Silver, Brons ...) with how often, what is included and how
// many customers have them. The pencil opens one plan right in the list: name, interval, Ingår (+ Ny), Ta bort.
// The bin on a tile removes a plan nobody uses; the last tile, "Ny plan", adds one. Saved by savePlan (actions.ts next to it); the plans are then used in Ny bokning,
// on a job (Ändra abonnemang), on Kunder and in the sidebar's Planer.

import { useActionState, useState, useTransition } from "react";
import { Minus, Plus, FilePenLine, Repeat, Trash2, Users } from "lucide-react";
import { savePlan } from "@/app/dashboard/installningar/actions";
import type { FormState } from "@/app/dashboard/actions";
import { includesOf, visitsPerYear, type PlanRow } from "@/lib/customers";

const initial: FormState = { ok: false, message: "" };
const field = "h-11 w-full min-w-0 rounded-xl border border-edge-strong bg-canvas px-2.5 text-base";
const step = "press flex size-11 items-center justify-center rounded-xl text-fg disabled:opacity-40";
const chip = "rounded-lg px-2.5 py-1 text-sm";
const kunder = (n: number) => `${n} ${n === 1 ? "kund" : "kunder"}`;

// counts: customers per plan (abonnemang not ended).
export default function PlanList({ plans, counts }: { plans: PlanRow[]; counts: Record<string, number> }) {
  const [state, formAction, pending] = useActionState(savePlan, initial);
  const [, startTransition] = useTransition();
  // The plan open for changes: its name, "" for a new one, null for none. One at a time keeps a phone tidy.
  const [open, setOpen] = useState<string | null>(null);
  // A good save closes the plan (the page brings the saved plans).
  const [seen, setSeen] = useState(state);
  if (state !== seen) {
    setSeen(state);
    if (state.ok) setOpen(null);
  }
  // Which plan the last save was for, so its error is not shown on another plan opened after Avbryt.
  const [sentFor, setSentFor] = useState<string | null>(null);
  const send = (data: FormData) => {
    setSentFor(open);
    startTransition(() => formAction(data));
  };
  // Remove a plan, asked first: the bin on a tile and Ta bort in the open plan both use this.
  const removePlan = (name: string) => {
    if (!window.confirm(`Ta bort planen ${name}?`)) return;
    const data = new FormData();
    data.set("key", name);
    data.set("remove", "1");
    send(data);
  };
  const edit = (plan: PlanRow, isNew: boolean) => (
    <PlanEdit
      // A new key per plan: opening another plan starts from its own saved values.
      key={isNew ? "new:" : plan.name}
      plan={plan}
      isNew={isNew}
      count={counts[plan.name] ?? 0}
      known={includesOf(plans)}
      canRemove={plans.length > 1}
      pending={pending}
      message={!state.ok && sentFor === open ? state.message : ""}
      onSend={send}
      onRemove={() => removePlan(plan.name)}
      onCancel={() => setOpen(null)}
    />
  );

  return (
    <div className="flex flex-col gap-3">
      {/* Square tiles, three in a row on a computer (two on a phone); a fourth plan starts the next row.
          A plan being changed takes the whole row, its form needs the room. */}
      <ul className="grid grid-cols-2 gap-3 @3xl/main:grid-cols-3">
        {plans.map((p) =>
          open === p.name ? (
            <li key={p.name} className="col-span-full rounded-2xl border border-edge p-4">
              {edit(p, false)}
            </li>
          ) : (
            // Three layers: the name, the one number that matters (visits a year, how customers compare plans),
            // then the details with icons. aspect-square: a square; with many Ingår it grows taller instead.
            <li key={p.name} className="flex aspect-square flex-col rounded-2xl border border-edge p-4">
              <div className="flex items-start justify-between gap-2">
                <span className="min-w-0 text-xl leading-tight break-words">{p.name}</span>
                <button
                  type="button"
                  aria-label={`Ändra ${p.name}`}
                  title={`Ändra ${p.name}`}
                  onClick={() => setOpen(p.name)}
                  className="press flex size-10 shrink-0 items-center justify-center rounded-xl border border-edge-strong hover:bg-fg/5"
                >
                  <FilePenLine size={18} strokeWidth={1.8} aria-hidden />
                </button>
              </div>
              <p className="mt-auto flex items-baseline gap-1.5 pt-3">
                <span className="font-num text-4xl font-light tabular-nums">{visitsPerYear(p.weeks, "Helår")}</span>
                <span className="text-sm text-fg-muted">besök/år</span>
              </p>
              {p.includes.length > 0 && (
                <ul aria-label="Ingår" className="mt-2 flex flex-wrap gap-1">
                  {p.includes.map((i) => (
                    <li key={i} className={`${chip} bg-fg/5`}>
                      {i}
                    </li>
                  ))}
                </ul>
              )}
              {/* The details, and the bin. A plan in use (or the last one) cannot go: the bin is greyed with the
                  reason; the server checks again, also for ended abonnemang. */}
              <div className="mt-3 flex items-end gap-2 border-t border-edge pt-3">
                <dl className="flex min-w-0 flex-1 flex-col gap-1 text-xs text-fg-muted">
                  <div className="flex items-center gap-1.5">
                    <dt>
                      <Repeat size={13} aria-label="Intervall" />
                    </dt>
                    <dd className="truncate">var {p.weeks}:e vecka</dd>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <dt>
                      <Users size={13} aria-label="Kunder" />
                    </dt>
                    <dd className="truncate">{kunder(counts[p.name] ?? 0)}</dd>
                  </div>
                </dl>
                <button
                  type="button"
                  aria-label={`Ta bort ${p.name}`}
                  title={(counts[p.name] ?? 0) > 0 ? `Används av ${kunder(counts[p.name] ?? 0)}` : plans.length <= 1 ? "Minst en plan behövs" : `Ta bort ${p.name}`}
                  disabled={pending || (counts[p.name] ?? 0) > 0 || plans.length <= 1}
                  onClick={() => removePlan(p.name)}
                  className="press flex size-10 shrink-0 items-center justify-center rounded-xl border border-edge-strong text-warn hover:bg-fg/5 disabled:text-fg-subtle disabled:opacity-40"
                >
                  <Trash2 size={17} strokeWidth={1.8} aria-hidden />
                </button>
              </div>
            </li>
          ),
        )}
        {open === "" ? (
          <li className="col-span-full rounded-2xl border border-edge p-4">{edit({ name: "", weeks: 8, includes: ["Utsida"] }, true)}</li>
        ) : (
          // Ny plan: the last tile in the grid, so it lines up with the plans instead of floating over the card.
          <li className="aspect-square">
            <button
              type="button"
              onClick={() => setOpen("")}
              className="press flex size-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-edge-strong text-fg-muted hover:bg-fg/5 hover:text-fg"
            >
              <span className="flex size-11 items-center justify-center rounded-xl bg-accent text-on-accent">
                <Plus size={20} aria-hidden />
              </span>
              Ny plan
            </button>
          </li>
        )}
      </ul>
      {/* A bin on a tile that the server refused (an ended abonnemang still uses the plan). */}
      {!state.ok && state.message && open === null && sentFor === null && (
        <p role="alert" className="text-warn">
          {state.message}
        </p>
      )}
      {state.ok && (
        <p aria-live="polite" className="text-success">
          {state.message}
        </p>
      )}
    </div>
  );
}

// One plan being changed (or made). Ingår: the usual things and every plan's, tap to add or take away;
// "+ Ny" adds a new one to the choices (saved with the plan).
function PlanEdit({
  plan,
  isNew,
  count,
  known,
  canRemove,
  pending,
  message,
  onSend,
  onRemove,
  onCancel,
}: {
  plan: PlanRow;
  isNew: boolean;
  count: number;
  known: string[];
  canRemove: boolean;
  pending: boolean;
  message: string;
  onSend: (data: FormData) => void;
  onRemove: () => void; // Ta bort: the same as the bin on the tile (removePlan in PlanList)
  onCancel: () => void;
}) {
  const [weeks, setWeeks] = useState(plan.weeks);
  const [includes, setIncludes] = useState(plan.includes);
  const [choices, setChoices] = useState(() => [...new Set([...known, ...plan.includes])]);
  const [draft, setDraft] = useState("");

  const addDraft = () => {
    const text = draft.trim();
    if (!text) return;
    setChoices((c) => (c.includes(text) ? c : [...c, text]));
    setIncludes((v) => (v.includes(text) ? v : [...v, text]));
    setDraft("");
  };

  return (
    <form
      className="flex flex-col gap-4"
      // Sent by hand so a refused save keeps what was typed.
      onSubmit={(e) => {
        e.preventDefault();
        onSend(new FormData(e.currentTarget));
      }}
    >
      <input type="hidden" name="key" value={plan.name} />
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold text-fg-muted">Namn</span>
        <input name="name" defaultValue={plan.name} required maxLength={30} autoFocus={isNew} className={field} />
      </label>

      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold text-fg-muted">Intervall</span>
        {/* The same stepper as TermsPicker. */}
        <div className="flex items-center justify-between gap-2 rounded-xl border border-edge-strong bg-canvas py-0.5 pr-0.5 pl-3">
          <span aria-live="polite">
            Var <b className="font-num tabular-nums">{weeks}</b>:e vecka
          </span>
          <span className="flex">
            <button type="button" aria-label="Kortare intervall" disabled={weeks <= 1} onClick={() => setWeeks(weeks - 1)} className={step}>
              <Minus size={18} aria-hidden />
            </button>
            <button type="button" aria-label="Längre intervall" disabled={weeks >= 52} onClick={() => setWeeks(weeks + 1)} className={step}>
              <Plus size={18} aria-hidden />
            </button>
          </span>
        </div>
        <input type="hidden" name="interval_weeks" value={weeks} />
      </div>

      <div role="group" aria-label="Ingår" className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold text-fg-muted">Ingår</span>
        <div className="flex flex-wrap gap-1.5">
          {choices.map((i) => {
            const on = includes.includes(i);
            return (
              <label key={i} className={`cursor-pointer ${chip} ${on ? "bg-fg text-canvas" : "bg-fg/5"}`}>
                <input
                  type="checkbox"
                  name="includes"
                  value={i}
                  checked={on}
                  onChange={() => setIncludes((v) => (on ? v.filter((x) => x !== i) : [...v, i]))}
                  className="sr-only"
                />
                {i}
              </label>
            );
          })}
        </div>
        <div className="flex gap-2">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            // Enter adds the new thing instead of saving the whole plan.
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addDraft();
              }
            }}
            maxLength={30}
            placeholder="Något nytt som ingår"
            aria-label="Något nytt som ingår"
            className={field}
          />
          <button
            type="button"
            onClick={addDraft}
            disabled={!draft.trim()}
            className="press flex h-11 shrink-0 items-center gap-1 rounded-xl border border-edge-strong px-3 font-semibold hover:bg-fg/5 disabled:opacity-40"
          >
            <Plus size={16} aria-hidden /> Ny
          </button>
        </div>
      </div>

      {!isNew && (
        <p className="text-sm text-fg-muted">
          Ett nytt intervall eller Ingår gäller nya abonnemang. Pågående behåller sitt.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={onCancel} className="press h-11 rounded-xl border border-edge-strong px-5 hover:bg-fg/5">
          Avbryt
        </button>
        <button type="submit" disabled={pending} className="press h-11 rounded-xl bg-accent px-5 font-semibold text-on-accent disabled:opacity-50">
          {pending ? "Sparar..." : "Spara"}
        </button>
        {/* A plan in use cannot go: its customers would lose their plan. */}
        {!isNew && (
          <button
            type="button"
            onClick={onRemove}
            disabled={pending || count > 0 || !canRemove}
            title={count > 0 ? `Används av ${kunder(count)}` : !canRemove ? "Minst en plan behövs" : undefined}
            className="press ml-auto h-11 rounded-xl px-4 font-semibold text-warn hover:bg-fg/5 disabled:opacity-40"
          >
            Ta bort
          </button>
        )}
      </div>
      {!isNew && count > 0 && <p className="text-sm text-fg-muted">Används av {kunder(count)}, så den kan inte tas bort.</p>}
      {message && (
        <p role="alert" className="text-warn">
          {message}
        </p>
      )}
    </form>
  );
}
