"use client";
// @map One customer in detail (Kundkortet): who (initials, name, kundnummer, address, state tag, the pencil for
// the contact details), Navigera, Ring, SMS and Ny bokning, then the Abonnemang card (plan, price, next visit,
// Pausa, Säg upp; the pencil changes it) or the Engång card (visits, latest, average, Starta abonnemang),
// Åtkomst (the customer's: portkod and Notis), Anteckning (the staff's own), RUT used this year and the latest visits.
// Shown in the right column on PC and inside a sheet on phones (KundBrowser decides).

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { ChevronRight, History, MapPin, MessageSquare, NotebookPen, Pencil, Phone, Plus, Repeat, Trash2 } from "lucide-react";
import { mapsUrl } from "@/lib/jobs";
import { useOpenJob } from "@/components/dashboard/jobs/useOpenJob";
import { KIND } from "@/lib/status";
import { NewBookingButton, useTravelFee, usePlans, usePriceItems } from "@/components/dashboard/NewBookingProvider";
import WindowPicker from "@/components/dashboard/booking/WindowPicker";
import { deleteCustomer, saveAccess, saveContact, saveStaffNote, saveSubscription, setSubscriptionStatus } from "@/app/dashboard/actions";
import { RUT_MAX, findPlan, includesOf, isSeason, type Customer } from "@/lib/customers";
import TermsPicker, { startTerms, type Terms } from "@/components/dashboard/booking/TermsPicker";
import { kr, NOTHING, TRAVEL, pickedOf, quote, tabsOf, type Picked, type Windows } from "@/lib/pricing";
import { RULES, cleanPersonnummer, type CustomerField } from "@/lib/customerRules";

const shortDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "UTC", day: "numeric", month: "short" });
const monthYear = new Intl.DateTimeFormat("sv-SE", { timeZone: "UTC", month: "short", year: "numeric" });
export const dayText = (key: string) => shortDay.format(new Date(`${key}T12:00:00Z`)).replace(".", "");
const sinceText = (key: string) => monthYear.format(new Date(`${key}T12:00:00Z`)).replace(".", "");

const ghost = "press flex h-11 items-center justify-center gap-2 rounded-xl border border-edge-strong px-4 hover:bg-fg/5";
const label = "text-sm text-fg-subtle";
// A framed part (Åtkomst, Anteckning, RUT, Historik): the same card as on the job card, so a phone sheet has clear parts.
const card = "flex flex-col gap-2 rounded-2xl border border-edge bg-surface p-4";
// Navigera, Ring, SMS: icon above the word, lifted by the card shadow (the same as on the job card).
const contact = "press flex flex-col items-center gap-1 rounded-xl bg-raised py-2.5 text-[13px] font-semibold shadow-[var(--card-shadow)]";
// An icon in a corner (the pencil, the note, the log): only the icon answers a touch, it darkens on hover and
// shrinks when pressed (.press); no square behind it. The tap area stays 44px for a thumb.
const cornerBtn = "press flex size-11 shrink-0 items-center justify-center rounded-xl text-fg-muted hover:text-fg disabled:opacity-40";

// admin: shows Ta bort kund. onRemoved: after it went (the list closes the sheet and forgets the choice).
export default function KundDetail({ c, today, admin = false, onRemoved }: { c: Customer; today: string; admin?: boolean; onRemoved?: () => void }) {
  const [editPlan, setEditPlan] = useState(false);
  const [editAccess, setEditAccess] = useState(false);
  const [editNote, setEditNote] = useState(false);
  const [editContact, setEditContact] = useState(false);
  // A line in Historik opens that job's card (the same JobSheet as on Jobb), to change it right here.
  // c: new customer data after a change saved in the card, so the job is read again.
  const { open: setOpenId, sheet: jobSheet } = useOpenJob(today, c);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const sub = c.sub && c.sub.status !== "cancelled" ? c.sub : null;
  const year = today.slice(0, 4);

  // Run a server action, show its answer, and close the form that sent it when it went well.
  const run = (job: () => Promise<{ ok: boolean; message: string }>, onOk?: () => void) =>
    startTransition(async () => {
      const r = await job();
      setMessage(r.ok ? "" : r.message);
      if (r.ok) onOk?.();
    });

  return (
    <div className="flex flex-col gap-5">
      {/* Who: the initials, the name on one line with the kundnummer under it, and the pencil for the contact details.
          Under that the address on the left and the state on the right (a big tag, like in the list). */}
      <header className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <span className="flex size-16 shrink-0 items-center justify-center rounded-full text-xl font-semibold ring-2 ring-[var(--accent)]">
            {c.initials}
          </span>
          <div className="flex min-w-0 flex-1 flex-col">
            {/* The pencil on the name's own line, level with the name. -my-1.5: its 44px tap area does not push
                the kundnummer down (the name's line is 32px). */}
            <div className="flex items-center justify-between gap-2">
              <h2 id="kund-title" className="truncate text-2xl font-normal">
                {c.name}
              </h2>
              <button
                type="button"
                onClick={() => setEditContact(true)}
                disabled={editContact}
                aria-label="Ändra kunduppgifter"
                title="Ändra kunduppgifter"
                className={`${cornerBtn} -my-1.5`}
              >
                <Pencil size={18} aria-hidden />
              </button>
            </div>
            {c.no && <span className="text-sm text-fg-subtle tabular-nums">Kundnr {c.no}</span>}
          </div>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="min-w-0 text-fg-muted">
            {c.address && <span className="block truncate">{c.address}</span>}
            {(c.postal || c.city) && <span className="block truncate">{[c.postal, c.city].filter(Boolean).join(" ")}</span>}
          </span>
          <StateBadge state={c.state} />
        </div>
      </header>

      {editContact && (
        <ContactForm
          c={c}
          pending={pending}
          onCancel={() => setEditContact(false)}
          onSave={(form) => run(() => saveContact(c.id, form), () => setEditContact(false))}
        />
      )}

      {/* The answer of the last action, near the top so it is seen (at the bottom it hid under Historik). */}
      {message && (
        <p role="alert" className="rounded-xl border border-warn/40 bg-warn-soft px-4 py-3 text-sm text-warn">
          {message}
        </p>
      )}

      {/* Drive there, call, text: the same three as on the job card. Then a new booking for this customer. */}
      <div className="grid grid-cols-3 gap-2">
        <a
          href={mapsUrl({ name: c.name, address: c.address, postal_code: c.postal.replace(/\s/g, ""), city: c.city })}
          target="_blank"
          rel="noreferrer"
          aria-disabled={!c.address}
          className={`${contact} ${c.address ? "" : "pointer-events-none opacity-40"}`}
        >
          <MapPin size={20} aria-hidden /> Navigera
        </a>
        <a href={c.phone ? `tel:${c.phone}` : undefined} aria-disabled={!c.phone} className={`${contact} ${c.phone ? "" : "pointer-events-none opacity-40"}`}>
          <Phone size={20} aria-hidden /> Ring
        </a>
        <a href={c.phone ? `sms:${c.phone}` : undefined} aria-disabled={!c.phone} className={`${contact} ${c.phone ? "" : "pointer-events-none opacity-40"}`}>
          <MessageSquare size={20} aria-hidden /> SMS
        </a>
      </div>
      <NewBookingButton
        preset={{ customerId: c.id }}
        className="press flex h-12 items-center justify-center gap-2 rounded-xl bg-accent font-bold text-on-accent"
      >
        <Plus size={18} aria-hidden /> Ny bokning
      </NewBookingButton>

      {/* Abonnemang (the plan, what it costs, the next visit) or Engång (what was done). The pencil, or
          Starta abonnemang, opens the abonnemang form here. */}
      <section aria-label={sub ? "Abonnemang" : "Engång"} className="flex flex-col gap-4 rounded-2xl bg-raised p-5">
        <div className="flex items-center justify-between gap-3">
          <span className={KIND[sub ? "abonnemang" : "engang"].className}>{KIND[sub ? "abonnemang" : "engang"].label}</span>
          {sub && !editPlan && (
            <button type="button" onClick={() => setEditPlan(true)} aria-label="Ändra abonnemang" title="Ändra abonnemang" className={cornerBtn}>
              <Pencil size={18} aria-hidden />
            </button>
          )}
        </div>

        {editPlan ? (
          <PlanForm
            customerId={c.id}
            current={sub}
            pending={pending}
            onCancel={() => setEditPlan(false)}
            onSave={(form) => run(() => saveSubscription(c.id, form), () => setEditPlan(false))}
          />
        ) : sub ? (
          <>
            <p className="-mt-1 flex items-baseline gap-2.5">
              <span className="text-4xl font-light">{sub.plan}</span>
              <span className="text-fg-muted">
                var {sub.interval_weeks}:e vecka · {sub.season}
              </span>
            </p>
            <Stats
              items={[
                ["Per besök", kr.format(sub.price_sek), sub.windows?.rut === false ? "utan RUT" : "efter RUT"],
                ["Nästa besök", c.next ? dayText(c.next) : sub.status === "paused" ? "Pausad" : "Ej bokad", ""],
                ["Kund sedan", c.since ? sinceText(c.since) : "Ny", ""],
              ]}
            />
            {sub.includes.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <span className={label}>Ingår</span>
                <ul className="flex flex-wrap gap-1.5">
                  {sub.includes.map((i) => (
                    <li key={i} className="rounded-lg bg-fg/5 px-2.5 py-1 text-sm">
                      {i}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {sub.windows && <WindowsList w={sub.windows} />}
            {/* Pausa on the left, Säg upp far to the right (and asks first), so it is not hit by mistake. */}
            <div className="flex items-center gap-2 border-t border-edge pt-3">
              <button
                type="button"
                disabled={pending}
                onClick={() => run(() => setSubscriptionStatus(c.id, sub.status === "paused" ? "active" : "paused"))}
                className={`${ghost} disabled:opacity-50`}
              >
                {sub.status === "paused" ? "Återuppta" : "Pausa"}
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => window.confirm(`Säga upp ${c.name}s abonnemang?`) && run(() => setSubscriptionStatus(c.id, "cancelled"))}
                className="press ml-auto h-11 px-2 text-sm font-semibold text-warn disabled:opacity-50"
              >
                Säg upp
              </button>
            </div>
          </>
        ) : (
          <>
            {/* Engång: the done visits of the last year (the bookings the page fetched). */}
            <p className="-mt-1 flex items-baseline gap-2.5">
              <span className="text-4xl font-light">{c.visits} besök</span>
              <span className="text-fg-muted">senaste året</span>
            </p>
            {c.sub?.status === "cancelled" && <p className="text-sm text-fg-muted">Abonnemanget är uppsagt. Kunden bokar nu en gång i taget.</p>}
            <Stats
              items={[
                ["Senast", c.lastVisit ? dayText(c.lastVisit.day) : "–", c.lastVisit ? kr.format(c.lastVisit.price) : ""],
                ["Nästa besök", c.next ? dayText(c.next) : "Ej bokad", ""],
                ["Snitt", c.avgPrice !== null ? kr.format(c.avgPrice) : "–", c.avgPrice !== null ? "per besök" : ""],
              ]}
            />
            {c.lastVisit?.windows && <WindowsList w={c.lastVisit.windows} title="Senaste fönster" />}
            <button type="button" onClick={() => setEditPlan(true)} className={`${ghost} h-12 font-semibold`}>
              <Repeat size={18} aria-hidden /> Starta abonnemang
            </button>
          </>
        )}
      </section>

      {/* Åtkomst: the customer's own (later from the website and Mina sidor). The staff can change it too. */}
      <section aria-labelledby="access" className={card}>
        <div className="flex items-center justify-between">
          <h3 id="access" className="flex flex-col">
            <span className={label}>Åtkomst</span>
            <span className="text-xs text-fg-subtle">Kunden ser och kan ändra den</span>
          </h3>
          {!editAccess && (
            <button type="button" onClick={() => setEditAccess(true)} aria-label="Ändra åtkomst" className="press rounded-lg p-1.5 text-fg-subtle hover:text-fg">
              <Pencil size={15} aria-hidden />
            </button>
          )}
        </div>
        {editAccess ? (
          <form
            className="flex flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const d = new FormData(e.currentTarget);
              run(() => saveAccess(c.id, String(d.get("portkod") ?? ""), String(d.get("notis") ?? "")), () => setEditAccess(false));
            }}
          >
            <input name="portkod" defaultValue={c.portkod} maxLength={40} placeholder="Portkod" className="h-11 rounded-xl border border-edge-strong bg-canvas px-3" />
            <textarea name="notis" defaultValue={c.notis} maxLength={500} rows={2} placeholder="Notis, t.ex. nyckel i brevlådan" className="rounded-xl border border-edge-strong bg-canvas px-3 py-2" />
            <div className="flex gap-2">
              <button type="button" onClick={() => setEditAccess(false)} className={ghost}>
                Avbryt
              </button>
              <button type="submit" disabled={pending} className="h-11 rounded-xl bg-accent px-4 font-semibold text-on-accent disabled:opacity-50">
                Spara
              </button>
            </div>
          </form>
        ) : (
          <dl className="grid grid-cols-[6rem_minmax(0,1fr)] gap-y-2">
            <dt className="text-fg-muted">Portkod</dt>
            <dd>{c.portkod || <span className="text-fg-subtle">Ingen</span>}</dd>
            <dt className="text-fg-muted">Notis</dt>
            <dd className="whitespace-pre-wrap">{c.notis || <span className="text-fg-subtle">Inget</span>}</dd>
          </dl>
        )}
      </section>

      {/* Anteckning: the staff's own note about the customer. The customer never sees it. */}
      <section aria-labelledby="staff-note" className={card}>
        <div className="flex items-center justify-between">
          <h3 id="staff-note" className={label}>
            Anteckning
          </h3>
          {!editNote && (
            <button type="button" onClick={() => setEditNote(true)} aria-label="Ändra anteckning" title="Ändra anteckning" className="press rounded-lg p-1.5 text-fg-subtle hover:text-fg">
              <NotebookPen size={15} aria-hidden />
            </button>
          )}
        </div>
        {editNote ? (
          <form
            className="flex flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const d = new FormData(e.currentTarget);
              run(() => saveStaffNote(c.id, String(d.get("note") ?? "")), () => setEditNote(false));
            }}
          >
            <textarea
              name="note"
              defaultValue={c.note}
              maxLength={1000}
              rows={3}
              placeholder="T.ex. betalar alltid sent, vill ha sms dagen innan"
              className="max-h-60 min-h-20 resize-none rounded-xl border border-edge-strong bg-canvas px-3 py-2 field-sizing-content"
            />
            <div className="flex gap-2">
              <button type="button" onClick={() => setEditNote(false)} className={ghost}>
                Avbryt
              </button>
              <button type="submit" disabled={pending} className="h-11 rounded-xl bg-accent px-4 font-semibold text-on-accent disabled:opacity-50">
                Spara
              </button>
            </div>
          </form>
        ) : (
          <p className={c.note ? "whitespace-pre-wrap" : "text-fg-subtle"}>{c.note || "Ingen anteckning"}</p>
        )}
      </section>

      {/* RUT used this year, against the yearly ceiling. */}
      <section aria-label={`RUT och ROT använt ${year}`} className={card}>
        <div className="flex items-baseline justify-between">
          <span className={label}>RUT och ROT använt {year}</span>
          <span className="tabular-nums">{kr.format(c.rutUsed)}</span>
        </div>
        <div
          role="meter"
          aria-valuemin={0}
          aria-valuemax={RUT_MAX}
          aria-valuenow={c.rutUsed}
          aria-label={`${kr.format(c.rutUsed)} av ${kr.format(RUT_MAX)}`}
          className="h-1.5 overflow-hidden rounded-full bg-fg/10"
        >
          <span className="block h-full rounded-full bg-[var(--glint)]" style={{ width: `${Math.min(100, (c.rutUsed / RUT_MAX) * 100)}%` }} />
        </div>
      </section>

      {/* One timeline, latest on top: the booked visits to come (lighter), a "Idag" line, then the past visits. */}
      {(c.history.length > 0 || c.coming.length > 0) && (
        <section aria-labelledby="hist" className={card}>
          <div className="flex items-center justify-between gap-3">
            <h3 id="hist" className={label}>
              Historik
            </h3>
            {/* Who changed this customer, their jobs and abonnemang, and exactly when. */}
            {/* -mr-3.5: the icon's middle sits right above the › arrows of the lines below (they end at the edge). */}
            <Link href={`/dashboard/logg?kund=${c.id}`} aria-label="Ändringslogg för kunden" title="Ändringslogg" className={`${cornerBtn} -mr-3.5`}>
              <History size={16} aria-hidden />
            </Link>
          </div>
          {/* Every line is a button: it opens that job's card (change, move, status, cancel). */}
          <ol className="-mx-2 flex flex-col">
            {c.coming.map((h) => (
              <li key={h.id}>
                <HistoryLine day={h.day} text={h.text} coming onOpen={() => setOpenId(h.id)} />
              </li>
            ))}
            {c.coming.length > 0 && c.history.length > 0 && (
              <li aria-hidden className="flex items-center gap-2 px-2 py-1 text-xs text-fg-subtle">
                Idag <span className="h-px flex-1 bg-edge" />
              </li>
            )}
            {c.history.map((h) => (
              <li key={h.id}>
                <HistoryLine day={h.day} text={h.text} onOpen={() => setOpenId(h.id)} />
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* Admin only: take away a customer made by mistake (with the abonnemang and booked visits). The server
          checks the role again and refuses a customer with Klar or Pågår jobs (they are in the books). */}
      {admin && (
        <AtTheEnd>
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              if (!window.confirm(`Ta bort ${c.name}?\n\nKunden, abonnemanget och de bokade besöken tas bort för gott (det syns i Ändringsloggen).`)) return;
              run(() => deleteCustomer(c.id), onRemoved);
            }}
            className="press flex h-11 items-center gap-2 rounded-xl px-4 text-warn hover:bg-fg/5 disabled:opacity-50"
          >
            <Trash2 size={16} aria-hidden /> Ta bort kund
          </button>
        </AtTheEnd>
      )}

      {jobSheet}
    </div>
  );
}

// One visit in Historik: the day, what happened, and an arrow that says it opens. Coming visits are lighter.
// The very end of the details: centred, far below the rest, and faint until it is scrolled fully into view, so a
// rare and final button (Ta bort kund) is only seen by someone who goes looking for it.
function AtTheEnd({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    // threshold 1: the whole button on screen. Set from the observer's answer, not while the effect runs.
    const watch = new IntersectionObserver(([e]) => setSeen(e.intersectionRatio >= 0.99), { threshold: [0, 1] });
    watch.observe(box);
    return () => watch.disconnect();
  }, []);
  return (
    <div
      ref={ref}
      // Faint and not tappable until seen whole; the fade is skipped for reduced motion.
      className={`mt-12 flex justify-center motion-safe:transition-opacity motion-safe:duration-500 ${seen ? "opacity-100" : "pointer-events-none opacity-15"}`}
    >
      {children}
    </div>
  );
}

function HistoryLine({ day, text, coming = false, onOpen }: { day: string; text: string; coming?: boolean; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`press grid min-h-10 w-full grid-cols-[4.5rem_minmax(0,1fr)_1rem] items-center rounded-lg px-2 text-left hover:bg-fg/5 ${coming ? "text-fg-muted" : ""}`}
    >
      <span className="text-fg-subtle tabular-nums">{dayText(day)}</span>
      <span className="truncate first-letter:uppercase">{text}</span>
      <ChevronRight size={16} aria-hidden className="text-fg-subtle" />
    </button>
  );
}

function Stats({ items }: { items: [string, string, string][] }) {
  return (
    <dl className="grid grid-cols-3 gap-2">
      {items.map(([term, value, under]) => (
        <div key={term} className="flex min-w-0 flex-col gap-0.5 rounded-xl bg-surface px-3 py-2">
          <dt className="truncate text-xs text-fg-subtle">{term}</dt>
          <dd className="truncate font-num text-[15px] font-semibold tabular-nums">{value}</dd>
          {under && <dd className="truncate text-xs text-fg-subtle">{under}</dd>}
        </div>
      ))}
    </dl>
  );
}

// One gem color per state (.gem-* in app/dashboard/theme.css), so every state is told apart at a glance in both looks.
const BADGE: Record<string, string> = {
  Aktiv: "gem-lime",
  Försenad: "gem-amber",
  Pausad: "gem-sapphire",
  Engång: "gem-amethyst",
  Uppsagd: "gem-ruby",
  Inaktiv: "gem-slate",
};
export function StateBadge({ state }: { state: string }) {
  return <span className={`gem shrink-0 ${BADGE[state] ?? BADGE.Inaktiv}`}>{state}</span>;
}

// Change name, personnummer, phone, e-mail and address. Each field is checked when you leave it (message under it),
// and all of them when you press Spara. The server checks again with the same rules.
type ContactField = CustomerField;
const CONTACT_FIELDS: [ContactField, string, React.InputHTMLAttributes<HTMLInputElement>][] = [
  ["personnummer", "Personnummer", { inputMode: "numeric", autoComplete: "off", placeholder: "ÅÅÅÅMMDD-XXXX" }],
  ["first_name", "Förnamn", { autoComplete: "given-name" }],
  ["last_name", "Efternamn", { autoComplete: "family-name" }],
  ["phone", "Telefon", { type: "tel", autoComplete: "tel" }],
  ["email", "E-post", { type: "email", autoComplete: "email" }],
  ["address", "Adress", { autoComplete: "address-line1" }],
  ["postal_code", "Postnummer", { inputMode: "numeric", autoComplete: "postal-code" }],
  ["city", "Ort", { autoComplete: "address-level2" }],
];

function ContactForm({
  c,
  pending,
  onSave,
  onCancel,
}: {
  c: Customer;
  pending: boolean;
  onSave: (form: FormData) => void;
  onCancel: () => void;
}) {
  const [errors, setErrors] = useState<Partial<Record<ContactField, string>>>({});
  const check = (key: ContactField, value: string) => setErrors((e) => ({ ...e, [key]: RULES[key](value) ?? undefined }));
  const start: Record<ContactField, string> = {
    first_name: c.firstName,
    last_name: c.lastName,
    personnummer: c.personnummer,
    phone: c.phone,
    email: c.email,
    address: c.address,
    postal_code: c.postal,
    city: c.city,
  };

  return (
    <form
      noValidate // our own messages under the fields instead of the browser's bubbles
      aria-label="Ändra kunduppgifter"
      // Two columns: förnamn and efternamn side by side, every other field across both.
      className="grid grid-cols-2 gap-3 rounded-2xl bg-raised p-5"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const found: Partial<Record<ContactField, string>> = {};
        for (const [key] of CONTACT_FIELDS) {
          const problem = RULES[key](String(data.get(key) ?? ""));
          if (problem) found[key] = problem;
        }
        setErrors(found);
        const first = Object.keys(found)[0];
        if (first) return e.currentTarget.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
        // A new personnummer changes who the RUT-avdrag is for: ask once before saving.
        const changed = cleanPersonnummer(String(data.get("personnummer"))) !== cleanPersonnummer(c.personnummer);
        if (c.personnummer && changed && !window.confirm(`Ändra personnumret för ${c.name}? Det används för RUT-avdraget.`)) return;
        onSave(data);
      }}
    >
      {CONTACT_FIELDS.map(([key, text, input]) => (
        <label
          key={key}
          className={`flex min-w-0 flex-col gap-1 text-sm text-fg-muted ${key === "first_name" || key === "last_name" ? "" : "col-span-2"}`}
        >
          {text}
          <input
            name={key}
            defaultValue={start[key]}
            aria-invalid={!!errors[key]}
            aria-describedby={errors[key] ? `edit-${key}-err` : undefined}
            onBlur={(e) => check(key, e.currentTarget.value)}
            onChange={(e) => errors[key] && check(key, e.currentTarget.value)}
            className={`h-11 w-full rounded-xl border bg-canvas px-3 text-base text-fg ${errors[key] ? "border-warn" : "border-edge-strong"}`}
            {...input}
          />
          {errors[key] && (
            <span id={`edit-${key}-err`} className="text-warn">
              {errors[key]}
            </span>
          )}
        </label>
      ))}
      <div className="col-span-2 flex gap-2">
        <button type="button" onClick={onCancel} className={ghost}>
          Avbryt
        </button>
        <button type="submit" disabled={pending} className="h-11 rounded-xl bg-accent px-4 font-semibold text-on-accent disabled:opacity-50">
          {pending ? "Sparar..." : "Spara"}
        </button>
      </div>
    </form>
  );
}

// The windows of an abonnemang: each part of the house (a Prislista tab) as a small heading, its windows
// as a bullet list under it, one kind per line, so staff can tick them off one by one on the visit.
function WindowsList({ w, title = "Fönster per besök" }: { w: Windows; title?: string }) {
  const parts = tabsOf(w.lines)
    .map((section) => ({ section, lines: w.lines.filter((l) => l.section === section) }))
    .filter((p) => p.lines.length);
  const fee = w.lines.find((l) => l.section === TRAVEL);
  const inside = parts.filter((p) => p.lines.some((l) => l.inside)).map((p) => p.section.toLowerCase());
  return (
    <div className="flex flex-col gap-0.5">
      <span className={label}>{title}</span>
      {parts.map((p) => (
        <div key={p.section} className="flex flex-col">
          <span className="text-fg-muted">{p.section}</span>
          {/* pl-7: the bullets sit a little in from the heading, so each tab's windows read as its own group. */}
          <ul className="mb-1 list-disc pl-7 marker:text-fg-subtle">
            {/* Övrigt lines are typed by hand, so two may share a name: the place keeps the key unique. */}
            {p.lines.map((l, i) => (
              <li key={`${l.name}-${i}`}>
                <span className="font-num tabular-nums">{l.qty}</span> {l.name.toLowerCase()}
              </li>
            ))}
          </ul>
        </div>
      ))}
      {inside.length > 0 && <span className="text-fg-muted">Invändigt: {inside.join(", ")}</span>}
      {w.frameless && <span className="text-fg-muted">Utan fönsterram</span>}
      {fee && <span className="text-fg-muted">{fee.name} {kr.format(fee.unit)}</span>}
      {!w.rut && <span className="text-fg-muted">Utan RUT-avdrag</span>}
    </div>
  );
}

// Start or change an abonnemang. Picking a plan fills in its usual interval and services.
function PlanForm({
  customerId,
  current,
  pending,
  onSave,
  onCancel,
}: {
  customerId: string;
  current: Customer["sub"];
  pending: boolean;
  onSave: (form: FormData) => void;
  onCancel: () => void;
}) {
  // Plan, period and interval: the same TermsPicker as Ny bokning. An old season name counts as Helår.
  const plans = usePlans();
  const [terms, setTerms] = useState<Terms>(() =>
    current ? { plan: current.plan, weeks: current.interval_weeks, season: isSeason(current.season) ? current.season : "Helår" } : startTerms(plans),
  );
  const [includes, setIncludes] = useState<string[]>(() => current?.includes ?? [...(findPlan(plans, startTerms(plans).plan)?.includes ?? [])]);
  // The windows of one visit. The price per visit comes only from them and the Prislista (shown as
  // "Att betala" in the picker, worked out again on the server): no typed prices.
  const priceItems = usePriceItems();
  const travelFee = useTravelFee();
  // Saved windows, or a new start with the Resa zone of where the customer lives.
  const [picked, setPicked] = useState<Picked>(() =>
    current?.windows ? pickedOf(current.windows) : { ...NOTHING, travel: travelFee(customerId) },
  );
  const hasWindows = quote(priceItems, picked).hasWindows;

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(new FormData(e.currentTarget));
      }}
    >
      {/* Picking a plan also fills in its usual services (Ingår), which can still be changed. */}
      <TermsPicker
        value={terms}
        onChange={(next) => {
          if (next.plan !== terms.plan) setIncludes([...(findPlan(plans, next.plan)?.includes ?? [])]);
          setTerms(next);
        }}
      />
      <fieldset className="flex flex-wrap gap-1.5">
        <legend className="mb-1 text-sm text-fg-muted">Ingår</legend>
        {[...new Set([...includesOf(plans), ...includes])].map((i) => {
          const on = includes.includes(i);
          return (
            <label key={i} className={`cursor-pointer rounded-lg px-2.5 py-1 text-sm ${on ? "bg-fg text-canvas" : "bg-fg/5"}`}>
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
      </fieldset>
      {priceItems.length > 0 && (
        <WindowPicker items={priceItems} value={picked} onChange={setPicked} />
      )}
      {priceItems.length === 0 && <p className="text-sm text-warn">Prislistan är tom. Fyll i den under Inställningar &gt; Prislista.</p>}
      <div className="flex gap-2">
        <button type="button" onClick={onCancel} className={ghost}>
          Avbryt
        </button>
        <button
          type="submit"
          disabled={pending || !findPlan(plans, terms.plan) || !hasWindows}
          className="h-11 rounded-xl bg-accent px-4 font-semibold text-on-accent disabled:opacity-50"
        >
          {pending ? "Sparar..." : hasWindows ? "Spara" : "Välj fönster"}
        </button>
      </div>
    </form>
  );
}
