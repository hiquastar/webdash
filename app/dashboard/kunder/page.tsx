// @map Kunder page: abonnemang money per month, late abonnemang, and every customer as a list
// with a detail panel (PC) or a sheet from the bottom (phone). The counting is in lib/customers.ts.

import { redirect } from "next/navigation";
import { AlertTriangle, Medal, Plus, Users } from "lucide-react";
import { and, lt, min, ne } from "drizzle-orm";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { bookings } from "@/lib/db/schema";
import { loadCustomers, loadRecentBookings } from "@/app/dashboard/data";
import { NewBookingButton } from "@/components/dashboard/NewBookingProvider";
import HeaderSearch from "@/components/dashboard/HeaderSearch";
import Sparkline from "@/components/dashboard/Sparkline";
import KundBrowser from "@/components/dashboard/kunder/KundBrowser";
import { FILTERS, describe, groupByCustomer, subscriptionSummary, type Filter } from "@/lib/customers";
import { one, DAY, MONTHS, keyOf, todayKey } from "@/lib/jobs";
import { kr } from "@/lib/pricing";

export const metadata = { title: "Kunder" };

export default async function KunderPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");

  const now = new Date();
  const today = todayKey(now);
  // Every customer with their abonnemang, and bookings from 400 days back and ahead: the same reads as the
  // layout's sidebar (app/dashboard/data.ts), so they run once for both.
  const since = new Date(now.getTime() - 400 * DAY).toISOString();
  const [customerRows, bookingRows, olderRows] = await Promise.all([
    loadCustomers(),
    loadRecentBookings(),
    // Older visits, only for "Kund sedan": each customer's first visit before the last 400 days. [] if it fails.
    getDb()
      .select({ customer_id: bookings.customer_id, first: min(bookings.starts_at) })
      .from(bookings)
      .where(and(lt(bookings.starts_at, since), ne(bookings.status, "cancelled")))
      .groupBy(bookings.customer_id)
      .catch(() => []),
  ]);
  const error = !customerRows || !bookingRows;
  const byCustomer = groupByCustomer(bookingRows ?? []);
  const firstVisit = new Map(olderRows.flatMap((b) => (b.first ? [[b.customer_id, keyOf(b.first)] as const] : [])));
  const customers = (customerRows ?? []).map((c) => describe(c, byCustomer.get(c.id) ?? [], today, now.getTime(), firstVisit.get(c.id)));
  const sum = subscriptionSummary(customers, today);
  // Without the bookings every abonnemang would look late, so nobody is listed (or mailed) until they load.
  const late = bookingRows ? customers.filter((c) => c.state === "Försenad") : [];

  const sp = await searchParams;
  const f = one(sp.f);
  const filter: Filter = FILTERS.includes(f as Filter) ? (f as Filter) : "alla";
  // ?plan=Guld (from the sidebar "Planer"): only that plan's customers.
  const plan = one(sp.plan);

  // "Skicka påminnelse": one e-mail to all late customers (blind copy, they do not see each other).
  const lateMails = late.map((c) => c.email).filter(Boolean);
  const reminder = `mailto:?bcc=${encodeURIComponent(lateMails.join(","))}&subject=${encodeURIComponent(
    "Dags för fönsterputs",
  )}&body=${encodeURIComponent("Hej!\n\nDet är dags för nästa fönsterputs. Svara på det här mejlet eller ring oss så bokar vi en tid.\n\nVänliga hälsningar")}`;

  return (
    <div className="flex flex-col gap-6 px-4 pt-6 pb-8 md:px-10 md:pt-9">
      {/* @container/head: the search beside the title sizes itself to the room left on this line. */}
      <header className="@container/head flex flex-wrap items-center gap-3">
        {/* The title and its two numbers on one line: every customer (people icon) and those with an abonnemang
            (a medal: an abonnemang is a plan, Guld, Silver, Brons). The words stay as the numbers' names for screen readers and on hover. */}
        {/* items-center like Översikt: the title and labels on the search button's middle line. */}
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
          <h1 className="text-[34px] leading-none font-normal tracking-tight md:text-[40px]">Kunder</h1>
          <span className="flex items-center gap-2 text-fg-muted">
            <span className="flex h-8 items-center gap-1.5 rounded-[10px] border border-edge-strong px-2.5 text-sm md:text-base" title={`${customers.length} kunder`}>
              <Users size={17} aria-hidden />
              <span className="font-num tabular-nums">{customers.length}</span>
              <span className="sr-only">kunder</span>
            </span>
            <span className="flex h-8 items-center gap-1.5 rounded-[10px] border border-edge-strong px-2.5 text-sm md:text-base" title={`${sum.active + sum.paused} med abonnemang`}>
              <Medal size={17} aria-hidden />
              <span className="font-num tabular-nums">{sum.active + sum.paused}</span>
              <span className="sr-only">med abonnemang</span>
            </span>
          </span>
        </div>
        {/* Filters the list below as you type (live: the words go in ?q=, KundBrowser follows). */}
        <HeaderSearch
          action="/dashboard/kunder"
          q={one(sp.q) ?? ""}
          label="Sök kund"
          placeholder="Sök namn, adress, telefon, e-post, personnr, kundnr"
          live
        />
        {/* The same button as on Översikt and Jobb, so the search does not move between the pages: full with room
            (43rem), else a square +. */}
        <NewBookingButton className="press hidden size-11 shrink-0 items-center justify-center gap-2 rounded-[12px] border border-dashed border-edge-strong text-fg hover:bg-fg/5 md:inline-flex @[43rem]/head:w-40 @[43rem]/head:rounded-[14px]">
          <Plus size={16} strokeWidth={2} aria-hidden />
          <span className="sr-only @[43rem]/head:not-sr-only">Ny kund</span>
        </NewBookingButton>
      </header>

      {error && (
        <p role="alert" className="text-warn">
          Kunde inte hämta kunderna.
        </p>
      )}

      <div className="grid gap-4 @4xl/main:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <section aria-labelledby="abo" className="flex min-w-0 flex-col gap-2 rounded-2xl border border-edge bg-surface p-5 md:p-6">
          <h2 id="abo" className="text-base font-normal md:text-lg">
            Abonnemang per månad
          </h2>
          <span className="text-5xl leading-tight font-light tracking-[-0.03em] whitespace-nowrap tabular-nums md:text-6xl">
            {kr.format(sum.perMonth)}
          </span>
          <span className="text-fg-muted">
            {sum.active} aktiva · {sum.paused} pausade
            {sum.cancelledThisMonth > 0 && (
              <>
                {" "}
                · <strong className="text-fg">{sum.cancelledThisMonth} uppsagd</strong> i {MONTHS[Number(today.slice(5, 7)) - 1]}
              </>
            )}
          </span>
          {sum.trend.some((v) => v > 0) && (
            <div className="mt-2 w-[220px] max-w-full [&_svg]:h-auto [&_svg]:w-full">
              <Sparkline values={sum.trend} label={`Abonnemang per månad, senaste 12 månaderna, nu ${kr.format(sum.perMonth)}`} />
            </div>
          )}
        </section>

        <section
          aria-labelledby="late"
          className={`flex min-w-0 flex-col gap-2 rounded-2xl border p-5 md:p-6 ${late.length ? "border-warn/30 bg-surface" : "border-edge bg-surface"}`}
        >
          <h2 id="late" className="flex items-center gap-2.5 text-base font-normal md:text-lg">
            <AlertTriangle size={20} aria-hidden className={late.length ? "text-warn" : "text-fg-subtle"} /> Försenade
          </h2>
          <p className="text-fg-muted">
            {late.length === 0
              ? "Alla abonnemang ligger i fas."
              : `${late.length} abonnemang har passerat sitt intervall utan bokning.`}
          </p>
          {lateMails.length > 0 && (
            <a
              href={reminder}
              className="press mt-auto flex h-11 items-center self-start rounded-[12px] border border-dashed border-warn/40 px-4 text-warn hover:bg-warn-soft"
            >
              Skicka påminnelse
            </a>
          )}
        </section>
      </div>

      <KundBrowser customers={customers} today={today} initialFilter={filter} initialPlan={plan && plan.length <= 30 ? plan : null} initialQuery={one(sp.q) ?? ""} initialId={one(sp.k) ?? null} admin={session.user.role === "admin"} />
    </div>
  );
}
