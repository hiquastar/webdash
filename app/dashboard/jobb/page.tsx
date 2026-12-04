// @map Jobb page: loads one month from the database, the year overview, the "Att åtgärda" list, and search in all jobs.
import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus, X } from "lucide-react";
import { and, count as countRows, eq, gte, inArray, like, lt, or } from "drizzle-orm";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { bookings, customers } from "@/lib/db/schema";
import { findJobs, jobsPerMonth } from "@/lib/db/bookings";
import { isNumberQuery, likeFold, ownNumber, searchDigits } from "@/lib/fold";
import { NewBookingButton } from "@/components/dashboard/NewBookingProvider";
import {
  MONTHS,
  MONTHS_SHORT,
  cleanSearch,
  groupByMonth,
  keyOf,
  monthParam,
  monthTitle,
  monthWindow,
  nowIso,
  one,
  parseMonth,
  shiftMonth,
  todayKey,
  totals,
  type Booking,
} from "@/lib/jobs";
import JobsBrowser from "@/components/dashboard/jobs/JobsBrowser";
import JobPanel from "@/components/dashboard/jobs/JobPanel";
import YearBars from "@/components/dashboard/jobs/YearBars";
import AttentionList from "@/components/dashboard/jobs/AttentionList";
import JobTabs from "@/components/dashboard/jobs/JobTabs";
import RequestList from "@/components/dashboard/RequestList";
import { loadRequests } from "@/app/dashboard/data";
import HeaderSearch from "@/components/dashboard/HeaderSearch";
import { kr } from "@/lib/pricing";

export const metadata = { title: "Jobb" };

// Jobs whose customer matches: a sub-select of customer ids, so the job card still gets all its fields (findJobs).
const ofCustomers = (where: ReturnType<typeof or>) =>
  inArray(bookings.customer_id, getDb().select({ id: customers.id }).from(customers).where(where));

export default async function JobsPage({ searchParams }: PageProps<"/dashboard/jobb">) {
  if (!(await getSession())) redirect("/login");

  // 1. The server cares about the tab, the month and the search words. Day and status are handled in the browser.
  const sp = await searchParams;
  // Kalender, Att åtgärda, or Förfrågningar (booking requests from the site, also where the staff e-mail leads).
  const flik = one(sp.flik);
  const tab = flik === "atgarda" || flik === "forfragningar" ? flik : "kalender";
  const q = cleanSearch(one(sp.q));
  const searching = q.length >= 2;
  // A job number: up to 7 digits, with or without "#", not starting with 0 (that is a phone number).
  const jobNo = ownNumber(q);
  // likeFold: å ä ö (and a, o) become "_", one letter of any kind, so "Asa" finds "Åsa". SQLite's LIKE ignores
  // upper and lower case (for a to z), like ilike did.
  const pattern = `%${likeFold(q)}%`;
  // Phones are saved as digits only (0701740605), "+46 70" counts as "070". Only for a search that is a number:
  // "Storgatan 1212" must not also find every phone holding 1212.
  const digits = isNumberQuery(q) ? searchDigits(q) : "";
  const customerSearch = or(
    like(customers.name, pattern),
    like(customers.address, pattern),
    like(customers.email, pattern),
    ...(digits.length >= 4 ? [like(customers.phone, `%${digits}%`), like(customers.phone, pattern), like(customers.personnummer, `%${digits}%`)] : []),
  );
  const today = todayKey();
  const month = parseMonth(one(sp.m), today);
  const thisMonth = parseMonth(undefined, today);
  const isThisMonth = monthParam(month) === monthParam(thisMonth);
  const link = (m: string, extra = "") => `/dashboard/jobb?m=${m}${extra}`;

  // 2. Questions to the database, all at the same time.
  const { from, to } = monthWindow(month);
  const now = nowIso();
  const isLate = and(inArray(bookings.status, ["confirmed", "in_progress"]), lt(bookings.starts_at, now));
  const { data: [monthJobs, late, lateCount, yearRows, found], error } = await Promise.all([
    // a) every job in the month
    findJobs(and(gte(bookings.starts_at, from), lt(bookings.starts_at, to))),
    // b) jobs that have passed but are still Bokad or Pågår, newest first. The rows only on the Att åtgärda tab;
    //    the tab's number always (counted by the database, so it matches the sidebar).
    tab === "atgarda" ? findJobs(isLate, { newestFirst: true }) : Promise.resolve([]),
    getDb().select({ n: countRows() }).from(bookings).where(isLate).then(([r]) => r.n),
    // c) jobs per Swedish month for the whole year
    // (from January's window start to December's window end: both reach a day past the month, so 31 December counts)
    jobsPerMonth(month.year, monthWindow({ year: month.year, month: 0 }).from, monthWindow({ year: month.year, month: 11 }).to),
    // d) search in all jobs ever: a number ("1253" or "#1253") finds that job and the jobs of the customer with
    //    that kundnummer (both start at 1001), and from 4 digits also customers whose phone or personnummer holds
    //    it ("9101", the end of a phone number); other words search the customer's name, address, e-mail, phone
    //    and personnummer.
    !searching
      ? Promise.resolve([])
      : jobNo !== null
        ? Promise.all([
            findJobs(eq(bookings.job_no, jobNo), { limit: 1 }),
            // "#1253" is only a number: no phone or personnummer that happens to hold 1253.
            // A personnummer only by its last four ("sista fyra"): "1985" is job #1985, not everyone born in 1985.
            findJobs(
              ofCustomers(or(eq(customers.customer_no, jobNo), ...(digits.length >= 4 && !q.startsWith("#") ? [like(customers.phone, `%${digits}%`), like(customers.personnummer, `%${digits}`)] : []))),
              { newestFirst: true, limit: 100 },
            ),
            // The job itself first, then the customer's other jobs (each once).
          ]).then(([byJob, byCustomer]) => [...byJob, ...byCustomer.filter((b) => !byJob.some((j) => j.id === b.id))])
        : findJobs(ofCustomers(customerSearch), { newestFirst: true, limit: 100 }),
  ]).then(
    (data) => ({ data, error: "" }),
    // The page still draws, with the reason on top.
    (e: Error) => ({ data: [[] as Booking[], [] as Booking[], 0, [] as { month: number; jobs: number }[], [] as Booking[]] as const, error: e.message }),
  );

  const jobs = monthJobs.filter((b) => keyOf(b.starts_at).startsWith(monthParam(month)));
  // The open requests: their count on the tab, the list on it (cached, one read per request).
  const requests = await loadRequests();
  const perMonth = new Map(yearRows.map((r) => [r.month, r.jobs]));
  const sum = totals(jobs, today);

  return (
    <div className="flex flex-col">
      <header className="@container/head flex flex-wrap items-center gap-3 px-4 pt-6 pb-1 md:px-10 md:pt-9">
        <h1 className="text-[34px] leading-none font-normal tracking-tight md:text-[40px]">Jobb</h1>
        {/* Row 1 is "Jobb", the tabs and the magnifier, which never leaves the top right. When the three do not
            fit (under 576px: title ~87 + tabs ~353 with two-digit badges + magnifier 44 + the square + 44 + gaps), the tabs go down to a
            row of their own, centred at their own size (JobTabs), and come back up as soon as there is room. */}
        <div className="order-last basis-full @[36rem]/head:order-none @[36rem]/head:basis-auto">
          <JobTabs
            tabs={[
              { href: link(monthParam(month)), label: "Kalender", active: tab === "kalender" && !searching },
              { href: link(monthParam(month), "&flik=atgarda"), label: "Åtgärda", active: tab === "atgarda" && !searching, badge: lateCount },
              { href: link(monthParam(month), "&flik=forfragningar"), label: "Inkorg", active: tab === "forfragningar" && !searching, badge: requests?.length },
            ]}
          />
        </div>

        {/* A plain form: Enter sends ?q=... to this page. Works even before JavaScript has loaded. */}
        <HeaderSearch
          action="/dashboard/jobb"
          q={q}
          label="Sök i alla jobb"
          placeholder="Sök jobbnr, kundnr, kund, telefon, adress"
          hidden={{ m: monthParam(month) }}
        /> 

        {/* The same button as on Översikt and Kunder, so the search never moves between the pages: "+ Ny bokning" with
            room (43rem, row 1 then holds everything), else a square + beside the search; on a phone the tab bar has the +. */}
        <NewBookingButton className="press hidden size-11 shrink-0 items-center justify-center gap-2 rounded-[12px] border border-dashed border-edge-strong text-fg hover:bg-fg/5 md:inline-flex @[43rem]/head:w-40 @[43rem]/head:rounded-[14px]">
          <Plus size={16} strokeWidth={2} aria-hidden />
          <span className="sr-only @[43rem]/head:not-sr-only">Ny bokning</span>
        </NewBookingButton>
      </header>

      {error && (
        <p role="alert" className="px-4 pt-4 text-warn md:px-10">
          Kunde inte hämta jobb: {error}
        </p>
      )}

      {searching ? (
        <div className="flex w-full max-w-5xl flex-col gap-3.5 px-4 py-5 md:px-10">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <p>
              <strong>{found.length === 100 ? "100+" : found.length}</strong>{" "}
              <span className="text-fg-muted">jobb för ”{q}”</span>
            </p>
            <Link
              href={link(monthParam(month))}
              className="flex h-9 items-center gap-1.5 rounded-[10px] border border-edge-strong px-3.5 font-bold hover:bg-raised"
            >
              <X size={16} aria-hidden /> Rensa sökning
            </Link>
          </div>
          <JobPanel groups={groupByMonth(found)} today={today} />
        </div>
      ) : tab === "forfragningar" ? (
        <div className="w-full max-w-3xl px-4 py-5 md:px-10">
          {requests ? <RequestList rows={requests} /> : <p role="alert" className="text-warn">Kunde inte hämta förfrågningarna.</p>}
        </div>
      ) : tab === "atgarda" ? (
        <div className="w-full max-w-5xl px-4 py-5 md:px-10">
          <AttentionList jobs={late} nowMs={Date.parse(now)} />
        </div>
      ) : (
        <JobsBrowser
          // key: start fresh when the month changes
          key={monthParam(month)}
          month={month}
          title={monthTitle(month)}
          jobs={jobs}
          today={today}
          defaultDay={isThisMonth ? Number(today.slice(8)) : null}
          prevHref={link(monthParam(shiftMonth(month, -1)), "&d=alla")}
          nextHref={link(monthParam(shiftMonth(month, 1)), "&d=alla")}
          todayHref={link(monthParam(thisMonth))}
          side={
            <>
              <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-edge bg-edge">
                <Total label="Intäkt, klara" value={kr.format(sum.revenue)} />
                <Total label="Bokat framåt" value={kr.format(sum.booked)} />
                <Total label="Jobb" value={String(sum.jobs)} note={`${sum.done} klara`} />
                <Total label="Avbokade" value={String(sum.cancelled)} />
              </dl>
              <div className="hidden lg:block">
                <YearBars
                  year={month.year}
                  bars={MONTHS_SHORT.map((label, i) => ({
                    label,
                    name: `${MONTHS[i]} ${month.year}`,
                    count: perMonth.get(i + 1) ?? 0,
                    // shortcut: made on the server, so a status chosen with the chips is not kept here (the
                    // arrows and swipes keep it, JobsBrowser); make these links in the browser if that matters.
                    href: link(monthParam({ year: month.year, month: i }), "&d=alla"),
                    current: i === month.month,
                    future: month.year > thisMonth.year || (month.year === thisMonth.year && i > thisMonth.month),
                  }))}
                />
              </div>
            </>
          }
        />
      )}
    </div>
  );
}

function Total({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="bg-surface px-4 py-3">
      <dt className="text-sm text-fg-muted">{label}</dt>
      <dd className="text-xl font-extrabold tabular-nums">
        {value} {note && <span className="text-sm font-semibold text-fg-muted">{note}</span>}
      </dd>
    </div>
  );
}
