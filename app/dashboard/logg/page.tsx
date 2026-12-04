// @map Ändringslogg (/dashboard/logg): every change in the dashboard, newest first, with who did it and the exact
// time (seconds). Search by job or customer number, name, phone, e-mail or address. Filter by person, by kind (Jobb, Kunder ...), by date, by one customer (?kund=) or one job
// (?jobb=), or open one single change (?post=). Linked from Inställningar, the job card and the customer card.
// The lines are written by the database (drizzle/0003_audit.sql) and can never be changed or deleted.

import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { and, count, desc, eq, gte, inArray, isNull, like, lt, max, or, type SQL } from "drizzle-orm";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { auditLog, customers } from "@/lib/db/schema";
import { cleanSearch, one, todayKey } from "@/lib/jobs";
import { isNumberQuery, likeFold, ownNumber, searchDigits } from "@/lib/fold";
import { initialsOf } from "@/lib/customers";
import OpenJobButton from "@/components/dashboard/jobs/OpenJobButton";
import { addDays, toIso } from "@/lib/when";
import { KINDS, actorName, describe, groupBySubject, isKind, jobTime, stamp, subjectTitle, type AuditRow } from "@/lib/audit";
import { STATUS, isStatus } from "@/lib/status";

export const metadata = { title: "Ändringslogg" };

const PAGE = 100; // changes per page (grouped by job, customer ... on the page)
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const ADMIN = "admin"; // ?vem=admin: changes made straight in Supabase (no staff login)
const field = "h-11 w-full min-w-0 rounded-xl border border-edge-strong bg-canvas px-3 text-base";

export default async function LogPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await getSession())) redirect("/login");

  // 1. The filters, from the address bar. Anything unknown is ignored, never sent to the database as it is.
  const sp = await searchParams;
  const vem = one(sp.vem) ?? "";
  const typ = one(sp.typ);
  const kund = UUID.test(one(sp.kund) ?? "") ? one(sp.kund)! : "";
  const jobb = UUID.test(one(sp.jobb) ?? "") ? one(sp.jobb)! : "";
  const fran = DAY_RE.test(one(sp.fran) ?? "") ? one(sp.fran)! : "";
  const till = DAY_RE.test(one(sp.till) ?? "") ? one(sp.till)! : "";
  const post = /^\d+$/.test(one(sp.post) ?? "") ? Number(one(sp.post)) : null;
  const page = Math.max(0, Number(one(sp.sida)) || 0);
  // Sök: a number is a job's or customer's own number ("1253", "#1253"); words find the customer by name,
  // e-mail or address, digits also by phone or personnummer, and any line by its name (a price row, a plan ...).
  const q = cleanSearch(one(sp.q));
  const qNo = ownNumber(q); // not starting with 0: that is part of a phone number or personnummer

  const today = todayKey(); // for the job card opened from a line

  // The customers the words point at (also their jobs and abonnemang are found through them).
  // A number is also a kundnummer (that customer's jobs and abonnemang too, not only the customer's own lines),
  // and with 4 digits or more the end of a phone number ("9101"). With "#" it is only a number.
  const db = getDb();
  let ofMatches: SQL | undefined; // lines about the customers the words point at
  // "+46 70" counts as "070", like on Kunder. Only for a search that is a number ("Storgatan 1212" is not).
  const digits = isNumberQuery(q) ? searchDigits(q) : "";
  if (q.length >= 2) {
    const pattern = `%${likeFold(q)}%`;
    const which = qNo === null ? [like(customers.name, pattern), like(customers.email, pattern), like(customers.address, pattern)] : [eq(customers.customer_no, qNo)];
    // Phones as the app saves them (digits only) and as typed (an older one may have a dash).
    // A job or customer number (qNo) finds a personnummer only by its last four: "1985" is not everyone born in 1985.
    const pnr = like(customers.personnummer, qNo === null ? `%${digits}%` : `%${digits}`);
    if (digits.length >= 4 && !q.startsWith("#")) which.push(like(customers.phone, `%${digits}%`), like(customers.phone, pattern), pnr);
    ofMatches = inArray(auditLog.customer_id, db.select({ id: customers.id }).from(customers).where(or(...which)));
  }

  // 2. The lines, newest first, one page at a time, and the people who have changed something (for the filter).
  // and() and or() leave out the filters that are not set (undefined).
  const where = and(
    post !== null ? eq(auditLog.id, post) : undefined,
    vem === ADMIN ? isNull(auditLog.actor_email) : vem ? eq(auditLog.actor_email, vem) : undefined,
    isKind(typ) ? inArray(auditLog.table_name, [...KINDS[typ].tables]) : undefined,
    kund ? eq(auditLog.customer_id, kund) : undefined,
    jobb ? eq(auditLog.booking_id, jobb) : undefined,
    qNo !== null ? or(eq(auditLog.ref_no, qNo), ofMatches) : q.length >= 2 ? or(like(auditLog.label, `%${likeFold(q)}%`), ofMatches) : undefined,
    // Whole Swedish days: from 00:00 on the first day to 00:00 after the last.
    fran ? gte(auditLog.at, toIso(fran, 0, 0)) : undefined,
    till ? lt(auditLog.at, toIso(addDays(till, 1), 0, 0)) : undefined,
  );
  // A failed read shows the reason and an empty log.
  const { data: [rows, total, emails], error } = await Promise.all([
    db.select().from(auditLog).where(where).orderBy(desc(auditLog.at), desc(auditLog.id)).limit(PAGE).offset(page * PAGE) as Promise<AuditRow[]>,
    db.select({ n: count() }).from(auditLog).where(where).then(([r]) => r.n),
    // Everyone who has changed something, the latest first.
    db
      .select({ actor_email: auditLog.actor_email })
      .from(auditLog)
      .groupBy(auditLog.actor_email)
      .orderBy(desc(max(auditLog.at)))
      .then((r) => r.map((p) => p.actor_email)),
  ]).then(
    (data) => ({ data, error: "" }),
    (e: Error) => ({ data: [[] as AuditRow[], 0, [] as (string | null)[]] as const, error: e.message }),
  );

  // 3. Links that keep the other filters: change one, drop one, or turn the page.
  const params = { q, vem, typ: isKind(typ) ? typ : "", kund, jobb, fran, till };
  const href = (change: Record<string, string | number | null>) => {
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...params, ...change })) {
      const value = v === null ? "" : String(v);
      if (value && value !== "0") next.set(k, value); // empty and page 0 stay out of the link
    }
    const s = next.toString();
    return s ? `/dashboard/logg?${s}` : "/dashboard/logg";
  };
  // The names for the customer or job filter chip, from the lines themselves (also after a delete).
  const subject = rows.find((r) => (jobb ? r.booking_id === jobb : r.customer_id === kund));

  return (
    <div className="flex max-w-4xl flex-col gap-5 px-4 pt-6 pb-8 md:px-10 md:pt-9">
      <header className="flex flex-col gap-1">
        <h1 className="text-[34px] leading-none font-normal tracking-tight md:text-[40px]">Ändringslogg</h1>
        <p className="text-fg-muted">Allt som ändrats i dashboarden, vem som gjorde det och exakt när. Loggen kan inte ändras eller raderas.</p>
      </header>

      {/* A plain form: Filtrera sends the choices in the address bar, so a filter can be shared as a link. */}
      <form className="grid grid-cols-2 gap-3 rounded-2xl border border-edge bg-surface p-4 @2xl/main:grid-cols-[1fr_1fr_1fr_1fr_auto] @2xl/main:items-end">
        {kund && <input type="hidden" name="kund" value={kund} />}
        {jobb && <input type="hidden" name="jobb" value={jobb} />}
        {/* The whole first row: what to look for. */}
        <label className="col-span-full flex flex-col gap-1.5">
          <span className="text-sm font-semibold text-fg-muted">Sök</span>
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Jobbnr, kundnr, namn, telefon, e-post, adress"
            className={field}
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold text-fg-muted">Vem</span>
          <select name="vem" defaultValue={vem} className={field}>
            <option value="">Alla</option>
            {emails.map((e) => (
              <option key={e ?? ADMIN} value={e ?? ADMIN}>
                {e ? `${actorName(e)} (${e})` : actorName(null)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold text-fg-muted">Vad</span>
          <select name="typ" defaultValue={params.typ} className={field}>
            <option value="">Allt</option>
            {Object.entries(KINDS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold text-fg-muted">Från</span>
          <input type="date" name="fran" defaultValue={fran} className={field} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold text-fg-muted">Till</span>
          <input type="date" name="till" defaultValue={till} className={field} />
        </label>
        <button type="submit" className="press col-span-2 h-11 rounded-xl bg-accent px-5 font-semibold text-on-accent @2xl/main:col-span-1">
          Filtrera
        </button>
      </form>

      {/* One customer, one job or one change: shown as a chip with ✕ to see everything again. */}
      {(kund || jobb || post !== null) && (
        <div className="flex flex-wrap gap-2">
          {kund && <FilterChip href={href({ kund: "" })} text={`Kund: ${subject?.label ?? "vald kund"}`} />}
          {jobb && (
            <FilterChip
              href={href({ jobb: "" })}
              text={`Jobb: ${subject?.label ?? "valt jobb"}${subject?.subject_at ? ` · ${jobTime(subject.subject_at)}` : ""}`}
            />
          )}
          {post !== null && <FilterChip href={href({})} text={`Ändring nr ${post}`} />}
        </div>
      )}

      {error ? (
        <p role="alert" className="text-warn">
          Kunde inte läsa loggen: {error}
        </p>
      ) : (
        <p className="text-sm text-fg-muted">
          <span className="font-num tabular-nums">{total}</span> {total === 1 ? "ändring" : "ändringar"}
          {total > PAGE && ` · sida ${page + 1} av ${Math.ceil(total / PAGE)}`}
        </p>
      )}

      {/* One card per job, customer, price row ...: what it is, then its changes inside, newest first, each with
          who did it and the exact time (the time is a link to that one change). */}
      <ol className="flex flex-col gap-3">
        {groupBySubject(rows).map((events) => {
          const head = events[0];
          const made = events.some((e) => e.action === "insert");
          const gone = events.some((e) => e.action === "delete");
          const refNo = events.find((e) => e.ref_no)?.ref_no ?? null;
          const when = events.find((e) => e.subject_at)?.subject_at;
          return (
            <li key={`${head.table_name}:${head.row_id}`} className="flex flex-col rounded-2xl border border-edge bg-surface">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-4 pt-4 pb-3">
                <span className="font-semibold">{subjectTitle({ table_name: head.table_name, ref_no: refNo })}</span>
                {head.label && <span className="text-fg-muted">{head.label}</span>}
                {made && <span className="rounded-md bg-[var(--success-soft)] px-2 py-0.5 text-xs font-semibold text-success">Ny</span>}
                {gone && <span className="rounded-md bg-[var(--warn-soft)] px-2 py-0.5 text-xs font-semibold text-warn">Borttagen</span>}
                {when && <span className="w-full text-sm text-fg-subtle first-letter:uppercase">{jobTime(when)}</span>}
              </div>
              <ol className="flex flex-col border-t border-edge">
                {events.map((e) => (
                  <Event key={e.id} e={e} />
                ))}
              </ol>
              {head.booking_id || (head.customer_id && head.customer_id !== kund) ? (
                <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-edge px-4 py-3 text-sm font-semibold text-accent">
                  {/* The job's card itself, as it is now (not for a job that was deleted). */}
                  {head.booking_id && !gone && <OpenJobButton id={head.booking_id} today={today} version={head.id} />}
                  {head.booking_id && head.booking_id !== jobb && (
                    <Link href={href({ jobb: head.booking_id, kund: "", post: null, sida: null })}>Allt om jobbet</Link>
                  )}
                  {head.customer_id && head.customer_id !== kund && (
                    <Link href={href({ kund: head.customer_id, jobb: "", post: null, sida: null })}>Allt om kunden</Link>
                  )}
                </div>
              ) : null}
            </li>
          );
        })}
        {!error && rows.length === 0 && (
          <li className="rounded-2xl border border-edge bg-surface p-8 text-center text-fg-muted">Inga ändringar för de här valen.</li>
        )}
      </ol>

      {/* Newer and older pages. */}
      {total > PAGE && (
        <nav aria-label="Sidor" className="flex justify-between gap-3">
          {page > 0 ? (
            <Link href={href({ sida: page - 1 })} className="press flex h-11 items-center gap-1 rounded-xl border border-edge-strong px-4 font-semibold hover:bg-fg/5">
              <ChevronLeft size={18} aria-hidden /> Nyare
            </Link>
          ) : (
            <span />
          )}
          {(page + 1) * PAGE < total && (
            <Link href={href({ sida: page + 1 })} className="press flex h-11 items-center gap-1 rounded-xl border border-edge-strong px-4 font-semibold hover:bg-fg/5">
              Äldre <ChevronRight size={18} aria-hidden />
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}

// One change inside a card: who (or "Automatiskt" after someone's tap), made or removed, and what changed (old -> new).
function Event({ e }: { e: AuditRow }) {
  const { lines } = describe(e);
  const who = actorName(e.actor_email);
  const verb = e.action === "insert" ? "skapade" : e.action === "delete" ? "tog bort" : "ändrade";
  return (
    <li className="grid grid-cols-[2rem_minmax(0,1fr)] gap-3 border-b border-edge px-4 py-3 last:border-b-0">
      <span
        className={`mt-0.5 flex size-8 items-center justify-center rounded-full text-xs font-semibold ${
          e.auto ? "border-[1.5px] border-dashed border-edge-strong text-fg-subtle" : "bg-raised"
        }`}
        aria-hidden
      >
        {/* From the user name in the e-mail (anna.berg -> "AB"; the shown name is cut to "Anna"). The sidebar
            uses the real name when one is saved in Konto, which the log does not have, so they can differ.
            No e-mail: changed in the Supabase SQL Editor. */}
        {e.auto ? "↻" : e.actor_email ? initialsOf(e.actor_email.split("@")[0]) : "S"}
      </span>
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span>
            <b className="font-semibold">{e.auto ? "Automatiskt" : who}</b> <span className="text-fg-muted">{verb}</span>
            {e.auto && <span className="text-fg-subtle"> efter en ändring av {who}</span>}
          </span>
          {/* The exact moment, to the second, in Swedish time. A link to this one change. */}
          <Link href={`/dashboard/logg?post=${e.id}`} className="font-num text-sm text-fg-subtle tabular-nums hover:underline">
            <time dateTime={e.at}>{stamp(e.at)}</time>
          </Link>
        </div>
        {lines.length > 0 && (
          <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
            {lines.map((l) => (
              <div key={l.field} className="contents">
                <dt className="text-fg-muted">{l.label}</dt>
                <dd className="flex min-w-0 flex-wrap items-center gap-x-1.5 break-words">
                  {l.from !== undefined && <Value table={e.table_name} field={l.field} raw={l.rawFrom} text={l.from} old={l.to !== undefined} />}
                  {l.from !== undefined && l.to !== undefined && <span className="text-fg-subtle">→</span>}
                  {l.to !== undefined && <Value table={e.table_name} field={l.field} raw={l.rawTo} text={l.to} />}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </li>
  );
}

// A value in a change. A job's status gets its coloured dot (the same as the calendar); an old value is struck out.
function Value({ table, field, raw, text, old = false }: { table: string; field: string; raw: unknown; text: string; old?: boolean }) {
  const status = table === "bookings" && field === "status" && isStatus(String(raw)) ? STATUS[String(raw) as keyof typeof STATUS] : null;
  return (
    <span className={`inline-flex items-center gap-1.5 ${old ? "text-fg-subtle line-through" : ""}`}>
      {status && <span aria-hidden className={`size-2 rounded-full ${status.dot}`} />}
      {text}
    </span>
  );
}

function FilterChip({ href, text }: { href: string; text: string }) {
  return (
    <Link href={href} className="press flex h-10 items-center gap-2 rounded-full bg-accent pr-3 pl-4 font-semibold text-on-accent">
      {text}
      <X size={16} aria-label="Ta bort filtret" />
    </Link>
  );
}
