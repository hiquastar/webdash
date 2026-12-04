// @map Dashboard shell: picks the theme and builds the frame around every page.
// PC:    [menu rail] [ panel: sidebar | page ]
// Phone: the page, with a floating tab bar at the bottom.
// Also keeps the Ny bokning panel ready.

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import "./theme.css"; // the light (Graphite) and dark (Ink) looks
import DashboardNav from "@/components/dashboard/DashboardNav";
import Sidebar, { type SidebarCounts } from "@/components/dashboard/Sidebar";
import NewBookingProvider from "@/components/dashboard/NewBookingProvider";
import { loadBookingFormData } from "@/app/dashboard/ny/data";
import { and, count as countRows, eq, gte, inArray, lt, ne } from "drizzle-orm";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { bookingRequests, bookings } from "@/lib/db/schema";
import { DAY, keyOf, monthParam, nowIso, parseMonth, todayKey } from "@/lib/jobs";
import { placeTree, type PlaceTree } from "@/lib/places";
import { describe, groupByCustomer, inFilter, inPlan, type CustomerRow } from "@/lib/customers";
import { loadCustomers, loadPlanList, loadRecentBookings } from "@/app/dashboard/data";

export default async function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  // The real login check, before any customer is read. proxy.ts only sees that a cookie exists, and a page's own
  // check runs beside this layout, not before it: without this line a made-up cookie got the sidebar's names.
  if (!(await getSession())) redirect("/login");

  // "light" or "dark" if the user picked one. Nothing means: follow the device.
  const theme = (await cookies()).get("theme")?.value;
  const dataTheme = theme === "light" || theme === "dark" ? theme : undefined;

  // Loaded once here. A layout stays when you move between dashboard pages, so this does not run on every click.
  // The customer list is asked for once (app/dashboard/data.ts) and shared by the Ny bokning panel, the sidebar
  // and the Kunder page.
  const customers = loadCustomers();
  const [form, side] = await Promise.all([
    loadBookingFormData(customers),
    loadSidebar(customers),
  ]);

  return (
    <div
      data-theme={dataTheme}
      className="app min-h-dvh bg-canvas text-fg md:flex md:gap-3 md:bg-[var(--outer)] md:p-3"
    >
      <NewBookingProvider {...form}>
        <DashboardNav />
        {/* The big rounded panel (PC). On phones it is just the page. */}
        <div className="flex min-w-0 flex-1 md:rounded-[28px] md:bg-[var(--panel)] md:shadow-[var(--lift)]">
          <Sidebar {...side} />
          {/* pb-24 leaves room for the bottom tab bar on phones.
              @container/main: pages size themselves by the room they really get (the sidebar takes some),
              not by the window width. */}
          <main className="@container/main min-w-0 flex-1 bg-canvas pb-24 md:m-2 md:rounded-[22px] md:pb-0 md:shadow-[inset_0_2px_6px_rgb(0_0_0/0.08)] lg:ml-0">
            {children}
          </main>
        </div>
      </NewBookingProvider>
    </div>
  );
}

// Who is logged in, and the numbers next to the sidebar items.
// A count whose data failed to load is undefined: the Sidebar then shows no badge, never a wrong number.
async function loadSidebar(
  customerList: Promise<CustomerRow[] | null>,
): Promise<{ email: string; fullName: string; admin: boolean; counts: SidebarCounts; areas: PlaceTree }> {
  const session = await getSession(); // who is logged in (lib/auth.ts)
  const db = getDb();
  const now = nowIso();
  const today = todayKey();
  // Today's jobs: fetch a day on each side, then keyOf() picks the Swedish day (summer time safe).
  const t = Date.now();
  const from = new Date(t - DAY).toISOString();
  const to = new Date(t + 2 * DAY).toISOString();
  const [near, customers, late, recent, planList, requests] = await Promise.all([
    db
      .select({ starts_at: bookings.starts_at })
      .from(bookings)
      .where(and(gte(bookings.starts_at, from), lt(bookings.starts_at, to), ne(bookings.status, "cancelled")))
      .then((rows) => rows.filter((b) => keyOf(b.starts_at) === today).length, () => undefined),
    customerList,
    // Passed but still Bokad or Pågår: the same rule as the "Att åtgärda" tab. Only the count, no rows.
    db
      .select({ n: countRows() })
      .from(bookings)
      .where(and(inArray(bookings.status, ["confirmed", "in_progress"]), lt(bookings.starts_at, now)))
      .then(([r]) => r.n, () => undefined),
    // Visits from 400 days back and ahead: who is late, who is a one off customer (shared with Kunder).
    loadRecentBookings(),
    loadPlanList(),
    // Open booking requests from the site (Förfrågningar).
    db
      .select({ n: countRows() })
      .from(bookingRequests)
      .where(eq(bookingRequests.status, "open"))
      .then(([r]) => r.n, () => undefined),
  ]);
  // Bokade, Pågår, Avbokade: this month's jobs, the same list their links open (Jobb, the whole month).
  // Taken from the visits already read (400 days back and all coming), keyOf() picks the Swedish month.
  // undefined (they failed to load): no badges.
  const month = monthParam(parseMonth(undefined, today));
  const monthJobs = recent?.filter((b) => keyOf(b.starts_at).startsWith(month));
  const planNames = planList.plans.map((p) => p.name);
  const byCustomer = groupByCustomer(recent ?? []);
  const people = (customers ?? []).map((c) => describe(c, byCustomer.get(c.id) ?? [], today, t));
  const n = (f: Parameters<typeof inFilter>[1]) => (customers ? people.filter((c) => inFilter(c, f)).length : undefined);
  const email = session?.user.email ?? "";
  // The staff member's own name (Konto), on their user row: read with the session, no extra query.
  const fullName = session?.user.name;
  return {
    email,
    fullName: typeof fullName === "string" ? fullName.trim() : "",
    admin: session?.user.role === "admin",
    // A count left undefined (its query failed) hides that badge in the sidebar.
    counts: {
      today: near,
      customers: customers?.length,
      booked: monthJobs?.filter((b) => b.status === "confirmed").length,
      ongoing: monthJobs?.filter((b) => b.status === "in_progress").length,
      cancelled: monthJobs?.filter((b) => b.status === "cancelled").length,
      late,
      requests,
      subscribed: n("abonnemang"),
      oneOff: n("engang"),
      // Late needs the bookings too: without them every abonnemang would look late.
      overdue: recent ? n("forsenade") : undefined,
      paused: n("pausade"),
      // Customers per plan, in the plans' own order (as in Inställningar).
      plans: customers ? Object.fromEntries(planNames.map((p) => [p, people.filter((c) => inPlan(c, p)).length])) : undefined,
    },
    areas: placeTree(customers ?? []),
  };
}
