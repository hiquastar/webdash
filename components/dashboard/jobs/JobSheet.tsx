"use client";
// @map Details of one job: a sheet from the bottom on phones, a panel on the right on PC.
// Top to bottom: the time (big), the customer card (kundnr, address, status, Navigera, Ring, SMS),
// the job card (Engång or Abonnemang, windows, price; the pencil changes them, or for a visit of an abonnemang
// the abonnemang itself from this visit on), the note (the notebook changes it),
// then the quiet ones: Flytta, Avboka (asks first) and, behind "Mer" (rare on purpose), Ta bort (asks first) and the job's Ändringslogg.

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import {
  Ban,
  CalendarClock,
  Ellipsis,
  History,
  Lock,
  MapPin,
  MessageSquare,
  NotebookPen,
  Pencil,
  Phone,
  Trash2,
  X,
} from "lucide-react";
import SheetFrame, { CloseButton } from "@/components/dashboard/SheetFrame";
import { useSheet } from "@/components/dashboard/useSheet";
import StatusButton from "@/components/dashboard/StatusButton";
import DateStrip from "@/components/dashboard/booking/DateStrip";
import TimeWheel from "@/components/dashboard/booking/TimeWheel";
import ServicePicker from "@/components/dashboard/booking/ServicePicker";
import WindowPicker from "@/components/dashboard/booking/WindowPicker";
import PriceLines from "@/components/dashboard/booking/PriceLines";
import {
  usePlans,
  usePriceItems,
  useServices,
} from "@/components/dashboard/NewBookingProvider";
import { partsOf, toIso } from "@/lib/when";
import { useClash } from "@/components/dashboard/booking/useClash";
import { DONE_LOCK_DAYS, isLocked, kindOf, mapsUrl, placeLine, type Booking } from "@/lib/jobs";
import { KIND } from "@/lib/status";
import { kr, TRAVEL, pickedOf, quote, type Picked } from "@/lib/pricing";
import TermsPicker, {
  startTerms,
  type Terms,
} from "@/components/dashboard/booking/TermsPicker";
import { findPlan, isSeason } from "@/lib/customers";
import {
  deleteBooking,
  rescheduleBooking,
  saveBookingNote,
  saveSubscriptionFrom,
  updateBookingStatus,
  updateBookingWindows,
} from "@/app/dashboard/actions";

// Swedish time, so a phone set to another time zone still shows when the job really starts.
const clock = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Stockholm",
  hour: "2-digit",
  minute: "2-digit",
});
const dayLong = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Stockholm",
  weekday: "long",
  day: "numeric",
  month: "long",
});

const action =
  "flex h-12 items-center justify-center gap-2 rounded-xl border border-edge-strong bg-raised font-bold";
const card =
  "flex flex-col gap-3 rounded-2xl border border-edge bg-surface p-4";
const label =
  "text-xs font-semibold tracking-[0.06em] text-fg-subtle uppercase";
const iconBtn =
  "press flex size-11 shrink-0 items-center justify-center rounded-xl text-fg-muted hover:bg-raised hover:text-fg";
// Navigera, Ring, SMS: icon above the word, easy to hit with a thumb. The theme's card shadow lifts them
// off the card (the same shadow as the cards and the sidebar highlight, in both looks).
const contact =
  "press flex flex-col items-center gap-1 rounded-xl bg-raised py-2.5 text-[13px] font-semibold shadow-[var(--card-shadow)]";
// Flytta and Avboka are used seldom: quiet text buttons, so Avboka is not hit by mistake.
// Two rows of two (Flytta, Avboka, then Ta bort, Logg): the same two columns in both, so each button sits
// right under the one above, and the pair is centred.
const pair = "grid grid-cols-[repeat(2,8rem)] justify-center gap-1";
const quiet =
  "press flex h-11 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-fg-muted hover:bg-raised hover:text-fg";

export default function JobSheet({
  job,
  today,
  onClose,
}: {
  job: Booking;
  today: string;
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const [moving, setMoving] = useState(false);
  // Start the pickers on the job's current day and time.
  const [slot, setSlot] = useState(() => partsOf(job.starts_at));
  const newStart = toIso(slot.day, slot.hour, slot.minute);
  // Only check while Flytta is open. The job itself does not count as a clash.
  const { clash, checking } = useClash(moving ? newStart : "", job.id);
  const [message, setMessage] = useState("");
  const [deleting, setDeleting] = useState(false); // "are you sure?" is showing
  const [more, setMore] = useState(false); // "Mer" opened: Ta bort and the log are shown
  const [pending, startTransition] = useTransition();
  // The note (Anteckning): shown here, changed in place. note is what is saved, draft what is being typed.
  const [note, setNote] = useState(job.notes ?? "");
  const [draft, setDraft] = useState<string | null>(null); // null: not editing

  // Ändra jobbet open: the counted windows would be lost, so closing by mistake (a swipe, Esc) asks first.
  const [editingJob, setEditingJob] = useState(false);
  // Slides in and out, can be dragged down (phone) or right (PC) to close, and Esc closes it.
  // dismiss closes with the slide out, onClose would just make it vanish. close: after a save, no question.
  const { sheet, backdrop, dismiss, close } = useSheet(
    onClose,
    () => !editingJob || window.confirm("Stäng utan att spara? Ändringarna försvinner."),
  );

  // The keyboard starts on the close button.
  useEffect(() => closeRef.current?.focus(), []);

  const name = job.customers?.name ?? "Okänd";
  const address = job.customers?.address ?? "";
  const place = placeLine(job.customers); // "252 20 Helsingborg"
  const phone = job.customers?.phone ?? "";
  const starts = new Date(job.starts_at);
  const cancelled = job.status === "cancelled";
  // A visit of an abonnemang (linked, with its terms): the pencil changes the abonnemang, from this visit on.
  // An ended one (Säg upp) is not changed from an old visit: the pencil then changes only this job.
  const sub = job.subscription_id && job.subscriptions?.status !== "cancelled" ? job.subscriptions : null;
  const editWhat = sub ? "Ändra abonnemang" : "Ändra tjänst och fönster";

  function move() {
    setMessage("");
    startTransition(async () => {
      const result = await rescheduleBooking(job.id, newStart);
      done(result);
    });
  }

  function cancel() {
    if (!window.confirm(`Avboka jobbet hos ${name}?`)) return;
    startTransition(async () => {
      done(await updateBookingStatus(job.id, "cancelled"));
    });
  }

  function remove() {
    setMessage("");
    startTransition(async () => {
      done(await deleteBooking(job.id));
    });
  }

  // Saved: close. Refused: say why. Saved with a "men: ..." (the next abonnemang visit could not be booked):
  // stay open and say so, or nobody would know the customer is missing a visit.
  function done(result: { ok: boolean; message: string }) {
    if (result.ok && !result.message.includes("men:")) close();
    else setMessage(result.message);
  }

  function saveNote() {
    if (draft === null) return;
    setMessage("");
    startTransition(async () => {
      const result = await saveBookingNote(job.id, draft);
      setMessage(result.message);
      if (!result.ok) return;
      setNote(draft.trim());
      setDraft(null);
    });
  }

  function restore() {
    startTransition(async () => {
      const result = await updateBookingStatus(job.id, "confirmed");
      if (result.ok) close();
      else setMessage(result.message);
    });
  }

  return (
    <SheetFrame labelledBy="job-title" sheet={sheet} backdrop={backdrop} onDismiss={dismiss}>

        {/* Ändra jobbet (or Ändra abonnemang) fills the sheet; the job's cards come back after Spara or Avbryt. */}
        {editingJob ? (
          <JobEdit job={job} sub={sub} onDone={() => setEditingJob(false)} />
        ) : (
          <>
            {/* The time first and big: what you look for in the car. */}
            <header className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col">
                <span className="font-num text-[40px] leading-none font-light tracking-tight tabular-nums">
                  {clock.format(starts)}
                </span>
                <span className="mt-1.5 font-semibold first-letter:uppercase">
                  {dayLong.format(starts)}
                </span>
                {/* The job's own number, the same one the Ändringslogg shows. */}
                {job.job_no && (
                  <span className="text-sm font-semibold text-fg-subtle">
                    Jobb <span className="font-num tabular-nums">#{job.job_no}</span>
                  </span>
                )}
              </div>
              <CloseButton ref={closeRef} onClick={dismiss} />
            </header>

            {/* The customer: who, which kundnr, where, and the status in the corner. Then drive, call or text. */}
            <section aria-label="Kund" className={card}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-col">
                  <h2
                    id="job-title"
                    className="text-xl font-extrabold tracking-tight"
                  >
                    {name}
                  </h2>
                  {job.customers?.customer_no && (
                    <span className="text-sm font-semibold text-fg-subtle">
                      Kundnr{" "}
                      <span className="font-num tabular-nums">
                        {job.customers.customer_no}
                      </span>
                    </span>
                  )}
                  {address && (
                    <span className="mt-1.5 flex flex-col text-fg-muted">
                      <span>{address}</span>
                      {place && <span>{place}</span>}
                    </span>
                  )}
                </div>
                <StatusButton id={job.id} status={job.status} name={name} />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <a
                  href={mapsUrl(job.customers)}
                  target="_blank"
                  rel="noreferrer"
                  aria-disabled={!address}
                  className={`${contact} ${address ? "" : "pointer-events-none opacity-40"}`}
                >
                  <MapPin size={20} aria-hidden /> Navigera
                </a>
                <a
                  href={`tel:${phone}`}
                  aria-disabled={!phone}
                  className={`${contact} ${phone ? "" : "pointer-events-none opacity-40"}`}
                >
                  <Phone size={20} aria-hidden /> Ring
                </a>
                <a
                  href={`sms:${phone}`}
                  aria-disabled={!phone}
                  className={`${contact} ${phone ? "" : "pointer-events-none opacity-40"}`}
                >
                  <MessageSquare size={20} aria-hidden /> SMS
                </a>
              </div>
            </section>

            {/* Åtkomst: how to get in (the customer's portkod and Notis), right under the address, so it is
                there when you arrive. Only when the customer has one; it is changed on Kunder. */}
            {(job.customers?.portkod || job.customers?.notis) && (
              <section aria-label="Åtkomst" className={card}>
                <span className={label}>Åtkomst</span>
                <dl className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-baseline gap-y-2">
                  {job.customers.portkod && (
                    <>
                      <dt className="text-fg-muted">Portkod</dt>
                      <dd className="font-num text-lg tabular-nums">{job.customers.portkod}</dd>
                    </>
                  )}
                  {job.customers.notis && (
                    <>
                      <dt className="text-fg-muted">Notis</dt>
                      <dd className="whitespace-pre-wrap">{job.customers.notis}</dd>
                    </>
                  )}
                </dl>
              </section>
            )}

            {/* The job: service, windows and price. The pencil changes them (the price is worked out again). */}
            <section aria-label="Jobbet" className={card}>
              <div className="flex items-center justify-between gap-3">
                {/* The kind tag: a visit of an abonnemang (same color as on Kunder) or a one-time job. */}
                <span className="flex flex-wrap items-center gap-2">
                  <span className={label}>{job.services?.name ?? "Jobb"}</span>
                  <span className={KIND[kindOf(job)].className}>
                    {KIND[kindOf(job)].label}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setEditingJob(true)}
                  aria-label={editWhat}
                  title={editWhat}
                  className={iconBtn}
                >
                  <Pencil size={18} aria-hidden />
                </button>
              </div>
              <JobLines job={job} />
            </section>

            {/* The note: only the notebook button changes it (its own icon, the pencil is for the job), so a tap on the text never opens editing. */}
            <section aria-label="Anteckning" className={card}>
              {draft === null ? (
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className={label}>Anteckning</span>
                    <p
                      className={
                        note ? "whitespace-pre-wrap" : "text-fg-subtle"
                      }
                    >
                      {note || "Ingen anteckning"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDraft(note)}
                    aria-label={
                      note ? "Ändra anteckning" : "Skriv en anteckning"
                    }
                    title={note ? "Ändra anteckning" : "Skriv en anteckning"}
                    className={iconBtn}
                  >
                    <NotebookPen size={18} aria-hidden />
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  <label htmlFor="job-note" className={label}>
                    Anteckning
                  </label>
                  <textarea
                    id="job-note"
                    autoFocus
                    rows={3}
                    maxLength={500}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    // Esc here only stops editing; preventDefault tells the sheet not to close (useSheet).
                    onKeyDown={(e) => {
                      if (e.key !== "Escape") return;
                      e.preventDefault();
                      setDraft(null);
                    }}
                    placeholder="Till exempel portkod"
                    className="w-full rounded-xl border border-edge-strong bg-canvas px-4 py-3 text-base"
                  />
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setDraft(null)}
                      className={action}
                    >
                      Avbryt
                    </button>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={saveNote}
                      className={`${action} border-accent bg-accent text-on-accent disabled:opacity-50`}
                    >
                      {pending ? "Sparar..." : "Spara"}
                    </button>
                  </div>
                </div>
              )}
            </section>

            {!cancelled && (
              <div className="flex flex-col gap-2.5 border-t border-edge pt-5">
                {moving ? (
                  <>
                    <DateStrip
                      label="Ny dag"
                      today={today}
                      value={slot.day}
                      onChange={(day) => setSlot((s) => ({ ...s, day }))}
                    />
                    <span className="text-sm font-semibold text-fg-muted">
                      Ny tid
                    </span>
                    <TimeWheel
                      hour={slot.hour}
                      minute={slot.minute}
                      onChange={(hour, minute) =>
                        setSlot((s) => ({ ...s, hour, minute }))
                      }
                    />
                    {clash && (
                      <p
                        role="alert"
                        className="rounded-xl border border-warn/40 bg-warn-soft px-4 py-3 font-semibold text-warn"
                      >
                        {clash}
                      </p>
                    )}
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setMoving(false)}
                        className={action}
                      >
                        Tillbaka
                      </button>
                      <button
                        type="button"
                        onClick={move}
                        disabled={pending || !!clash || checking}
                        className="h-12 rounded-xl bg-accent font-extrabold text-on-accent disabled:opacity-50"
                      >
                        {pending ? "Sparar..." : "Spara ny tid"}
                      </button>
                    </div>
                  </>
                ) : (
                  <div className={pair}>
                    <button
                      type="button"
                      onClick={() => setMoving(true)}
                      className={quiet}
                    >
                      <CalendarClock size={16} aria-hidden /> Flytta
                    </button>
                    <button
                      type="button"
                      onClick={cancel}
                      disabled={pending}
                      className={`${quiet} text-warn hover:text-warn disabled:opacity-50`}
                    >
                      <Ban size={16} aria-hidden /> Avboka
                    </button>
                  </div>
                )}
              </div>
            )}

            {cancelled && (
              <button
                type="button"
                onClick={restore}
                disabled={pending}
                className={`${action} border-t`}
              >
                Återställ bokningen
              </button>
            )}

            {/* Delete: a quiet link first, then a clear question with the two choices. */}
            {deleting ? (
              <div
                role="alertdialog"
                aria-labelledby="del-q"
                className="flex flex-col gap-3 rounded-xl border border-warn/40 bg-warn-soft p-4"
              >
                <p id="del-q" className="flex flex-col gap-1">
                  <strong className="text-warn">Ta bort bokningen?</strong>
                  <span className="text-sm text-fg-muted">
                    Den hamnar i papperskorgen (Inställningar) och kan
                    återställas. Har kunden inga andra bokningar tas kunden
                    också bort. Ställde kunden in? Använd Avboka i stället, då
                    finns historiken kvar.
                  </span>
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setDeleting(false)}
                    className={action}
                  >
                    Behåll
                  </button>
                  <button
                    type="button"
                    onClick={remove}
                    disabled={pending}
                    className="h-12 rounded-xl bg-warn font-extrabold text-canvas disabled:opacity-50"
                  >
                    {pending ? "Tar bort..." : "Ta bort"}
                  </button>
                </div>
              </div>
            ) : more ? (
              // The rare tools, for control: delete for good, and who changed this job and exactly when.
              // Short words, centred like Flytta and Avboka above; the full meaning is the button's name.
              <div className={pair}>
                {/* A Klar job is income: deleted by mistake within a month of its day, then locked
                    (isLocked in lib/jobs.ts; the database refuses too, drizzle/0007_done_jobs_month.sql). */}
                {isLocked(job, today) ? (
                  <span
                    className={`${quiet} text-fg-subtle`}
                    title={`Ett klart jobb kan bara tas bort inom ${DONE_LOCK_DAYS} dagar, sedan är det en stängd intäkt.`}
                  >
                    <Lock size={16} aria-hidden /> Låst
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setDeleting(true)}
                    aria-label="Ta bort bokningen"
                    className={`${quiet} text-fg-subtle hover:text-warn`}
                  >
                    <Trash2 size={16} aria-hidden /> Ta bort
                  </button>
                )}
                <Link
                  href={`/dashboard/logg?jobb=${job.id}`}
                  aria-label="Ändringslogg för jobbet"
                  className={`${quiet} text-fg-subtle`}
                >
                  <History size={16} aria-hidden /> Logg
                </Link>
              </div>
            ) : (
              // Delete and the log are kept out of the way on purpose (only when really needed), behind one more tap.
              <button
                type="button"
                onClick={() => setMore(true)}
                aria-expanded={false}
                className={`${quiet} self-center text-fg-subtle`}
              >
                <Ellipsis size={16} aria-hidden /> Mer
              </button>
            )}

            {message && (
              <p role="alert" className="text-sm text-warn">
                {message}
              </p>
            )}
          </>
        )}
    </SheetFrame>
  );
}

// What the job contains: the windows and their prices (when booked with windows), RUT, and what the customer pays.
// The copy saved on the booking is shown, so a later Prislista change never changes an old job here.
function JobLines({ job }: { job: Booking }) {
  const w = job.windows;
  // Without windows the job only has its service price.
  if (!w) return <PriceLines lines={[]} rut={0} total={job.price_sek} />;
  return (
    <PriceLines
      lines={w.lines}
      frameless={w.frameless}
      rut={w.rut ? w.rutSek : null}
      total={job.price_sek}
    />
  );
}

// Change the service and the windows of a booked job, with the same pickers as Ny bokning.
// The server works the price out again (updateBookingWindows); the customer and the time stay.
// sub: a visit of an abonnemang. Then the terms are shown too, and the abonnemang is changed from this visit on
// (saveSubscriptionFrom): the coming visits get the new price, or new days when the interval or period changed.
function JobEdit({
  job,
  sub,
  onDone,
}: {
  job: Booking;
  sub?: Booking["subscriptions"];
  onDone: () => void;
}) {
  const services = useServices();
  const priceItems = usePriceItems();
  const plans = usePlans();
  // One service (Fönsterputs): it is used, also for an old job saved as Utvändig or Invändig puts.
  const [serviceId, setServiceId] = useState<number | null>(
    services.length === 1 ? services[0].id : (job.service_id ?? null),
  );
  const [picked, setPicked] = useState<Picked>(() => pickedOf(job.windows));
  const q = quote(priceItems, picked);
  const hasWindows = q.hasWindows;
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const name = job.customers?.name ?? "Kunden";
  // Lines of this job whose row is hidden or gone from the Prislista: the picker cannot show them,
  // so saving drops them. Said before Spara, not found out later on the bill.
  const gone = (job.windows?.lines ?? []).filter(
    (l) => l.section !== TRAVEL && !priceItems.some((i) => i.id === l.item),
  );
  const [terms, setTerms] = useState<Terms>(() =>
    sub && isSeason(sub.season)
      ? { plan: sub.plan, weeks: sub.interval_weeks, season: sub.season }
      : startTerms(plans),
  );

  return (
    <form
      className="flex flex-1 flex-col gap-5"
      // Sent by hand so a refused save keeps the choices.
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        setMessage("");
        startTransition(async () => {
          const result = sub
            ? await saveSubscriptionFrom(job.id, data)
            : await updateBookingWindows(job.id, data);
          if (result.ok) onDone();
          else setMessage(result.message);
        });
      }}
    >
      {/* What is changed in the middle (the sheet's title while editing), X on the right like the sheet's close button.
          X here only stops editing: the job's cards come back, nothing is saved. */}
      <header className="grid grid-cols-[2.75rem_1fr_2.75rem] items-center gap-2">
        <span aria-hidden />
        <div className="flex min-w-0 flex-col items-center text-center">
          <h2 id="job-title" className="text-xl font-bold tracking-tight">
            {sub ? "Ändra abonnemang" : "Ändra jobbet"}
          </h2>
          <span className="truncate text-[13px] text-fg-muted">
            {sub
              ? `${name} · från detta besök`
              : `${job.services?.name ?? "Jobb"} · ${name}`}
          </span>
        </div>
        <button
          type="button"
          onClick={onDone}
          aria-label="Avbryt"
          title="Avbryt"
          className="flex size-11 shrink-0 items-center justify-center rounded-full border border-edge hover:bg-raised"
        >
          <X size={20} aria-hidden />
        </button>
      </header>
      {sub && <TermsPicker value={terms} onChange={setTerms} />}
      {/* Ingår has no picker here, but saving the abonnemang sends it all: the same plan keeps what it includes,
          a new plan gets that plan's (as on Kunder, where picking a plan fills in its Ingår). */}
      {sub &&
        (terms.plan === sub.plan ? (sub.includes ?? []) : (findPlan(plans, terms.plan)?.includes ?? [])).map((i) => (
          <input key={i} type="hidden" name="includes" value={i} />
        ))}
      <ServicePicker
        services={services}
        value={serviceId}
        onChange={setServiceId}
      />
      {priceItems.length > 0 && (
        <WindowPicker
          items={priceItems}
          value={picked}
          onChange={setPicked}
          price={false}
        />
      )}
      {gone.length > 0 && (
        <p role="alert" className="text-sm text-warn">
          {gone.map((l) => l.name).join(", ")} finns inte längre i prislistan och tas bort från{" "}
          {sub ? "abonnemanget" : "jobbet"} om du sparar.
        </p>
      )}
      {message && (
        <p role="alert" className="text-sm text-warn">
          {message}
        </p>
      )}
      {/* Att betala and Spara stay at the bottom while the windows are counted (sticky, flush with the sheet's edge). */}
      <div className="sticky bottom-[calc(-1*max(1.25rem,env(safe-area-inset-bottom)))] -mx-5 mt-auto -mb-[max(1.25rem,env(safe-area-inset-bottom))] flex items-center justify-between gap-3 border-t border-edge bg-surface px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:-bottom-7 md:-mx-7 md:-mb-7 md:px-7 md:pb-7">
        <div aria-live="polite" className="flex min-w-0 flex-col">
          <span className="text-sm text-fg-muted">Att betala</span>
          <b className="font-num text-[22px] leading-tight font-semibold tabular-nums">
            {hasWindows ? kr.format(q.toPay) : "–"}
          </b>
          {hasWindows && (
            <span className="text-sm text-fg-muted">
              {sub && "per besök · "}
              {picked.rut ? `efter avdrag −${kr.format(q.rut)}` : "utan avdrag"}
            </span>
          )}
        </div>
        <button
          type="submit"
          disabled={pending || serviceId === null || !hasWindows}
          className="press h-[52px] shrink-0 rounded-[14px] bg-accent px-7 font-bold text-on-accent disabled:opacity-50"
        >
          {pending ? "Sparar..." : hasWindows ? "Spara" : "Välj fönster"}
        </button>
      </div>
    </form>
  );
}
