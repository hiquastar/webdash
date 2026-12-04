"use client";
// @map Konton on Inställningar, only for an admin: everyone who can log in, with their role, and Lägg till (an
// e-mail with a link to choose a password), Gör till admin/staff (never for another admin), Spärra/Häv spärr and
// Ta bort (a spärrad staff account). Saved by addStaff, setStaffRole, setStaffBlocked and removeStaff (actions.ts).
// The add form stays folded behind "Lägg till person" until it is needed, and folds again once added.

import { useActionState, useState, useTransition, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { addStaff, removeStaff, setStaffBlocked, setStaffRole } from "@/app/dashboard/installningar/actions";
import type { FormState } from "@/app/dashboard/actions";

export type AccountRow = { id: string; name: string; email: string; role: string; blocked: boolean; me: boolean };

const initial: FormState = { ok: false, message: "" };
const field = "h-11 w-full min-w-0 rounded-xl border border-edge-strong bg-canvas px-3 text-base";
const small = "press h-11 shrink-0 rounded-xl border border-edge-strong px-3 text-sm hover:bg-fg/5 disabled:opacity-50";

export default function Konton({ rows }: { rows: AccountRow[] }) {
  const [added, addAction, adding] = useActionState(addStaff, initial);
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<FormState>(initial);
  const [open, setOpen] = useState(false);
  // Fold the form after a person was added: follow the action's answer while rendering, not in an effect.
  const [seen, setSeen] = useState(added);
  if (added !== seen) {
    setSeen(added);
    if (added.ok) setOpen(false);
  }

  // onSubmit + startTransition (not action=...): a refused form keeps what was typed.
  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setResult(initial);
    startTransition(() => addAction(data));
  }
  const run = (job: () => Promise<FormState>) => startTransition(async () => setResult(await job()));
  const shown = result.message ? result : added;

  return (
    <div className="flex flex-col gap-4">
      {shown.message && (
        <p role={shown.ok ? "status" : "alert"} className={`rounded-xl px-4 py-3 text-sm ${shown.ok ? "bg-fg/5" : "border border-warn/40 bg-warn-soft text-warn"}`}>
          {shown.message}
        </p>
      )}
      <ul className="flex flex-col divide-y divide-edge rounded-xl border border-edge">
        {rows.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate">
                {r.name} {r.me && <span className="text-fg-muted">(du)</span>}
              </span>
              <span className="truncate text-sm text-fg-muted">
                {r.email} · {r.role === "admin" ? "Admin" : "Staff"}
                {r.blocked && <strong className="text-warn"> · Spärrad</strong>}
              </span>
            </div>
            {/* Another admin's role cannot be taken (lib/accountRules.ts), so no button for it; you can step down. */}
            {(r.me || r.role !== "admin") && (
              <button type="button" disabled={pending} className={small} onClick={() => run(() => setStaffRole(r.id, r.role === "admin" ? "staff" : "admin"))}>
                {r.role === "admin" ? "Gör till staff" : "Gör till admin"}
              </button>
            )}
            {/* Spärra: not yourself, not another admin (lib/accountRules.ts). Häv spärr stays for anyone spärrad. */}
            {!r.me && (r.role !== "admin" || r.blocked) && (
              <button type="button" disabled={pending} className={`${small} ${r.blocked ? "" : "text-warn"}`} onClick={() => run(() => setStaffBlocked(r.id, !r.blocked))}>
                {r.blocked ? "Häv spärr" : "Spärra"}
              </button>
            )}
            {/* Ta bort: only a spärrad staff account (step two after Spärra), asked first. */}
            {!r.me && r.blocked && r.role !== "admin" && (
              <button
                type="button"
                disabled={pending}
                className={`${small} text-warn`}
                onClick={() => {
                  if (window.confirm(`Ta bort kontot för ${r.name}?\n\nDet går inte att ångra. Jobben och Ändringsloggen finns kvar.`)) run(() => removeStaff(r.id));
                }}
              >
                Ta bort
              </button>
            )}
          </li>
        ))}
      </ul>

      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="press flex h-11 items-center justify-center gap-1.5 rounded-xl border border-dashed border-edge-strong font-semibold text-accent hover:bg-fg/5"
        >
          <Plus size={18} aria-hidden /> Lägg till person
        </button>
      ) : (
      // A refused form keeps what was typed (it stays open); a new person folds it, and it opens empty next time.
      <form onSubmit={add} className="grid gap-3 rounded-xl border border-dashed border-edge-strong p-4 @2xl/main:grid-cols-[1fr_1fr_auto_auto] @2xl/main:items-end">
        <label className="flex flex-col gap-1 text-sm">
          Namn
          <input name="name" required maxLength={80} autoComplete="off" autoFocus className={field} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          E-post
          <input name="email" type="email" required autoComplete="off" className={field} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Roll
          <select name="role" defaultValue="staff" className={field}>
            <option value="staff">Staff</option>
            <option value="admin">Admin</option>
          </select>
        </label>
        <div className="flex gap-2">
          <button type="button" onClick={() => setOpen(false)} className={`${small} flex-1 px-4 font-semibold @2xl/main:flex-none`}>
            Avbryt
          </button>
          <button type="submit" disabled={adding} className="press h-11 flex-1 rounded-xl bg-accent px-4 font-semibold text-on-accent disabled:opacity-50 @2xl/main:flex-none">
            {adding ? "Lägger till..." : "Lägg till"}
          </button>
        </div>
      </form>
      )}
    </div>
  );
}
