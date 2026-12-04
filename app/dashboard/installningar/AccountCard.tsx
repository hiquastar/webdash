"use client";
// @map The staff card on Konto (/dashboard/installningar/konto): a navy band with the company's name, big
// initials, the name and a "Personal" tag, then a row each for Namn, Personnummer, Telefon, Adress and the login e-mail.
// A tap on a row opens a panel with only that row's fields (from the bottom on a phone, from the right on PC,
// the same motion as Ny bokning: useSheet). Saved by saveAccount (actions.ts) on the Supabase login.
// Checks: lib/customerRules.ts (accountRule), here under each field and again on the server.

import { useEffect, useRef, useState, useTransition } from "react";
import { BadgeCheck, ChevronRight, IdCard, Mail, MapPin, Phone, UserRound, type LucideIcon } from "lucide-react";
import { saveAccount } from "@/app/dashboard/installningar/actions";
import { useSheet } from "@/components/dashboard/useSheet";
import SheetFrame, { CloseButton } from "@/components/dashboard/SheetFrame";
import { accountRule, fullName, type AccountField } from "@/lib/customerRules";
import { company } from "@/lib/company";
import { initialsOf } from "@/lib/customers";

type Values = Record<AccountField, string>;
// The rows that open a panel, and the fields each panel shows.
type Part = "name" | "personnummer" | "phone" | "address";
const PARTS: Record<Part, { title: string; fields: AccountField[] }> = {
  name: { title: "Namn", fields: ["first_name", "last_name"] },
  personnummer: { title: "Personnummer", fields: ["personnummer"] },
  phone: { title: "Telefon", fields: ["phone"] },
  address: { title: "Adress", fields: ["address", "postal_code", "city"] },
};
const LABEL: Record<AccountField, [string, React.InputHTMLAttributes<HTMLInputElement>]> = {
  first_name: ["Förnamn", { autoComplete: "given-name" }],
  last_name: ["Efternamn", { autoComplete: "family-name" }],
  // 10 digits (ÅÅMMDD-XXXX) or 12 are both fine: it is saved as 12 (cleanPersonnummer).
  personnummer: ["Personnummer", { inputMode: "numeric", autoComplete: "off", placeholder: "ÅÅMMDD-XXXX" }],
  phone: ["Mobilnummer", { type: "tel", autoComplete: "tel" }],
  address: ["Gata och nummer", { autoComplete: "address-line1" }],
  postal_code: ["Postnummer", { inputMode: "numeric", autoComplete: "postal-code" }],
  city: ["Ort", { autoComplete: "address-level2" }],
};

export default function AccountCard({ start, email }: { start: Values; email: string }) {
  const [open, setOpen] = useState<Part | null>(null);
  const name = fullName(start.first_name, start.last_name);
  const user = email.split("@")[0] ?? "";
  const initials = initialsOf(name || user); // the same letters as in the sidebar
  const pnr = start.personnummer; // saved as 12 digits: 19121212XXXX
  const where = [start.address, [start.postal_code, start.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");

  return (
    <>
      <section aria-label="Mitt konto" className="overflow-hidden rounded-2xl border border-edge bg-surface shadow-[var(--card-shadow)]">
        {/* The band: the company's colour (the rail's navy) and name, like a staff badge. */}
        <div className="relative h-24 bg-[var(--rail)] px-5 pt-4">
          <span className="text-xs tracking-[0.14em] text-[var(--rail-fg)] uppercase opacity-70">{company.name}</span>
          {/* The initials sit on the band's edge; the double ring lifts them off the band. */}
          <span className="absolute -bottom-10 left-5 flex size-20 items-center justify-center rounded-full bg-surface text-2xl font-semibold text-[var(--accent)] shadow-[0_0_0_4px_var(--surface),0_0_0_6px_var(--accent)]">
            {initials}
          </span>
        </div>
        <div className="flex flex-col gap-0.5 px-5 pt-12 pb-4">
          <span className={`truncate text-2xl font-normal ${name ? "" : "text-fg-subtle"}`}>{name || "Ditt namn"}</span>
          {user && <span className="truncate text-sm text-fg-subtle">{user}</span>}
          <span className="mt-2 flex w-fit items-center gap-1.5 rounded-full bg-raised px-2.5 py-0.5 text-sm font-semibold text-[var(--accent)]">
            <BadgeCheck size={15} aria-hidden /> Personal
          </span>
        </div>
        <ul className="flex flex-col border-t border-edge">
          <Row icon={UserRound} label="Namn" value={name} onOpen={() => setOpen("name")} />
          {/* The last four digits hidden on the card, so a glance at the phone does not show the whole number. */}
          <Row icon={IdCard} label="Personnummer" value={pnr ? `${pnr.slice(0, 8)}-••••` : ""} onOpen={() => setOpen("personnummer")} />
          <Row icon={Phone} label="Telefon" value={start.phone} onOpen={() => setOpen("phone")} />
          <Row icon={MapPin} label="Adress" value={where} onOpen={() => setOpen("address")} />
          {/* The login e-mail is not changed here (it is how you log in), so no arrow. */}
          <Row icon={Mail} label="E-post (inloggning)" value={email} />
        </ul>
      </section>

      {open && <EditSheet key={open} part={open} start={start} onClose={() => setOpen(null)} />}
    </>
  );
}

// One row: an icon in a soft tile, the label over the value. With onOpen it is a button with an arrow.
function Row({ icon: Icon, label, value, onOpen }: { icon: LucideIcon; label: string; value: string; onOpen?: () => void }) {
  const inner = (
    <>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-raised text-[var(--accent)]">
        <Icon size={18} strokeWidth={1.8} aria-hidden />
      </span>
      <span className="flex min-w-0 flex-1 flex-col text-left">
        <span className="text-sm text-fg-subtle">{label}</span>
        <span className={`truncate ${value ? "" : "text-fg-subtle"}`}>{value || "Ej angivet"}</span>
      </span>
      {onOpen && <ChevronRight size={18} aria-hidden className="shrink-0 text-fg-subtle" />}
    </>
  );
  const row = "flex w-full items-center gap-3 px-5 py-3";
  return (
    <li className="border-t border-edge first:border-t-0">
      {onOpen ? (
        <button type="button" onClick={onOpen} aria-label={`Ändra ${label.toLowerCase()}`} className={`press ${row} hover:bg-fg/5`}>
          {inner}
        </button>
      ) : (
        <div className={row}>{inner}</div>
      )}
    </li>
  );
}

// The panel with one row's fields. Only these are sent: saveAccount keeps the rest as they are saved now.
function EditSheet({ part, start, onClose }: { part: Part; start: Values; onClose: () => void }) {
  // Something typed: closing by mistake (a swipe, Esc, the backdrop) asks first, as Ny bokning does.
  // Set in the form's onInput, read only when closing. close (after a good save) does not ask.
  const touched = useRef(false);
  const { sheet, backdrop, dismiss, close } = useSheet(
    onClose,
    () => !touched.current || window.confirm("Stäng utan att spara? Det du har skrivit försvinner."),
  );
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<Partial<Record<AccountField, string>>>({});
  const [message, setMessage] = useState("");
  const { title, fields } = PARTS[part];
  const check = (key: AccountField, value: string) => setErrors((e) => ({ ...e, [key]: accountRule(key, value) ?? undefined }));
  // The keyboard starts in the first field (the panel is opened to type in it).
  const firstRef = useRef<HTMLInputElement>(null);
  useEffect(() => firstRef.current?.focus(), []);

  return (
    // The same frame as Ny bokning: a sheet from the bottom on a phone, a panel on the right on PC.
    <SheetFrame labelledBy="account-edit-title" sheet={sheet} backdrop={backdrop} onDismiss={dismiss} width="md:w-[420px]">
        <header className="flex items-center justify-between gap-3">
          <h2 id="account-edit-title" className="text-xl font-normal">
            {title}
          </h2>
          <CloseButton onClick={dismiss} />
        </header>

        <form
          noValidate // our own messages under the fields instead of the browser's bubbles
          onInput={() => {
            touched.current = true;
          }}
          className="grid grid-cols-2 gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            const found: Partial<Record<AccountField, string>> = {};
            for (const key of fields) {
              const problem = accountRule(key, String(data.get(key) ?? ""));
              if (problem) found[key] = problem;
            }
            setErrors(found);
            const first = Object.keys(found)[0];
            if (first) return e.currentTarget.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
            // Not action={...}: a refused save keeps what was typed. A good one slides the panel away.
            startTransition(async () => {
              const result = await saveAccount({ ok: false, message: "" }, data);
              if (result.ok) close();
              else setMessage(result.message);
            });
          }}
        >
          {fields.map((key, i) => {
            const [text, input] = LABEL[key];
            // Förnamn/efternamn and postnummer/ort side by side; a single field or the street across.
            const half = key === "first_name" || key === "last_name" || key === "postal_code" || key === "city";
            return (
              <label key={key} className={`flex min-w-0 flex-col gap-1 text-sm text-fg-muted ${half ? "" : "col-span-2"}`}>
                {text}
                <input
                  ref={i === 0 ? firstRef : undefined}
                  name={key}
                  defaultValue={start[key]}
                  aria-invalid={!!errors[key]}
                  aria-describedby={errors[key] ? `account-${key}-err` : undefined}
                  onBlur={(e) => check(key, e.currentTarget.value)}
                  onChange={(e) => errors[key] && check(key, e.currentTarget.value)}
                  className={`h-11 w-full rounded-xl border bg-canvas px-3 text-base text-fg ${errors[key] ? "border-warn" : "border-edge-strong"}`}
                  {...input}
                />
                {errors[key] && (
                  <span id={`account-${key}-err`} className="text-warn">
                    {errors[key]}
                  </span>
                )}
              </label>
            );
          })}
          {message && (
            <p role="alert" className="col-span-2 text-sm text-warn">
              {message}
            </p>
          )}
          <div className="col-span-2 mt-1 flex gap-2">
            <button type="button" onClick={dismiss} className="press flex h-11 items-center justify-center rounded-xl border border-edge-strong px-4 hover:bg-fg/5">
              Avbryt
            </button>
            <button type="submit" disabled={pending} className="press h-11 flex-1 rounded-xl bg-accent px-4 font-semibold text-on-accent disabled:opacity-50">
              {pending ? "Sparar..." : "Spara"}
            </button>
          </div>
        </form>
    </SheetFrame>
  );
}
