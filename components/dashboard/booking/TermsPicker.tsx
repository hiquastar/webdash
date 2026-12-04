"use client";
// @map The terms of an abonnemang: plan (the plans from Inställningar), period (Helår or Säsong) and how often,
// with about how many visits a year. One look in Ny bokning (AddBookingForm), Ändra abonnemang on a job
// (JobSheet) and the abonnemang form on Kunder (KundDetail). Sends plan, interval_weeks and season.

import { Minus, Plus } from "lucide-react";
import Choice from "@/components/dashboard/booking/Choice";
import { usePlans } from "@/components/dashboard/NewBookingProvider";
import { SEASONS, SEASON_TEXT, findPlan, visitsPerYear, type Plan, type PlanRow, type Season } from "@/lib/customers";

export type Terms = { plan: Plan; weeks: number; season: Season };
// Where a new abonnemang starts: the middle plan (Silver of Guld, Silver, Brons), Helår.
export const startTerms = (plans: PlanRow[]): Terms => {
  const p = plans[Math.floor((plans.length - 1) / 2)] ?? { name: "", weeks: 8 };
  return { plan: p.name, weeks: p.weeks, season: "Helår" };
};

const label = "text-sm font-semibold text-fg-muted";
const step = "press flex size-11 items-center justify-center rounded-xl text-fg disabled:opacity-40";

export default function TermsPicker({ value, onChange }: { value: Terms; onChange: (next: Terms) => void }) {
  const plans = usePlans();
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <span className={label}>Plan</span>
        {/* A plan brings its usual interval; the interval can still be changed below. */}
        <Choice
          label="Plan"
          options={plans.map((p) => ({ value: p.name, text: p.name, hint: `var ${p.weeks}:e v` }))}
          value={value.plan}
          onChange={(plan) => onChange({ ...value, plan, weeks: findPlan(plans, plan)?.weeks ?? value.weeks })}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <span className={label}>Period</span>
        <Choice
          label="Period"
          options={(Object.keys(SEASONS) as Season[]).map((s) => ({ value: s, text: s, hint: SEASON_TEXT[s] }))}
          value={value.season}
          onChange={(season) => onChange({ ...value, season })}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <span className={label}>Intervall</span>
        <div className="flex items-center justify-between gap-2 rounded-xl border border-edge-strong bg-canvas py-0.5 pr-0.5 pl-3">
          <span aria-live="polite">
            Var <b className="font-num tabular-nums">{value.weeks}</b>:e vecka ·{" "}
            <b className="font-num tabular-nums">≈ {visitsPerYear(value.weeks, value.season)}</b> besök/år
          </span>
          <span className="flex">
            <button type="button" aria-label="Kortare intervall" disabled={value.weeks <= 1} onClick={() => onChange({ ...value, weeks: value.weeks - 1 })} className={step}>
              <Minus size={18} aria-hidden />
            </button>
            <button type="button" aria-label="Längre intervall" disabled={value.weeks >= 52} onClick={() => onChange({ ...value, weeks: value.weeks + 1 })} className={step}>
              <Plus size={18} aria-hidden />
            </button>
          </span>
        </div>
      </div>
      <input type="hidden" name="plan" value={value.plan} />
      <input type="hidden" name="interval_weeks" value={value.weeks} />
      <input type="hidden" name="season" value={value.season} />
    </div>
  );
}
