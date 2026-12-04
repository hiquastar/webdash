"use client";
// @map The light sidebar next to the menu rail (big PC screens only, lg and up).
// Who is logged in, then groups with counts: Arbete (pages), Status and Historik (jump into Jobb, filtered),
// and "Kunder per område": one box per kommun (under a län heading once there are several län),
// inside it each ort, inside that each street.
// A street opens Jobb searched on that street.
// The chosen item is a lighter block that slides between the items, like the rail.

import { Fragment, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  CalendarDays,
  Ban,
  CircleAlert,
  CirclePause,
  Award,
  Repeat,
  ChevronRight,
  CircleCheck,
  CircleDot,
  Folder,
  Inbox,
  LayoutGrid,
  Search,
  Timer,
  Users,
  type LucideIcon,
} from "lucide-react";
import Segmented from "@/components/dashboard/Segmented";
import type { PlaceTree } from "@/lib/places";
import { NO_STREET, fold } from "@/lib/fold";
import { initialsOf } from "@/lib/customers";
import { settingsMenu } from "@/app/dashboard/installningar/menu";

// A missing count means its query failed: the badge is hidden, never a wrong 0.
export type SidebarCounts = {
  today?: number;
  customers?: number;
  booked?: number;
  ongoing?: number;
  cancelled?: number;
  late?: number;
  requests?: number; // open booking requests from the site (Förfrågningar)
  // Kunder page
  subscribed?: number;
  oneOff?: number;
  overdue?: number;
  paused?: number;
  // Customers per abonnemang plan (Guld, Silver, Brons), running or paused.
  plans?: Record<string, number>;
};

type Item = {
  href: string;
  label: string;
  icon: LucideIcon;
  count?: number;
  warn?: boolean;
};

type Props = {
  email: string;
  fullName: string; // "Anna Berg", or "" when not set in Supabase yet
  counts: SidebarCounts;
  areas: PlaceTree;
  admin: boolean; // Konton is listed under Personal only for an admin
};

export default function Sidebar({ email, fullName, counts, areas, admin }: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const [find, setFind] = useState("");
  const params = useSearchParams();
  // The page we are on, written like the links below, so we can compare them.
  const here =
    pathname === "/dashboard/jobb"
      ? params.get("flik") === "atgarda"
        ? "/dashboard/jobb?flik=atgarda"
        : params.get("status")
          ? `/dashboard/jobb?status=${params.get("status")}&d=alla`
          : "/dashboard/jobb"
      : pathname === "/dashboard/kunder" && params.get("plan")
        ? `/dashboard/kunder?plan=${encodeURIComponent(params.get("plan") ?? "")}`
        : pathname === "/dashboard/kunder" && params.get("f")
          ? `/dashboard/kunder?f=${params.get("f")}`
          : pathname;
  // The item you just tapped lights up at once, before the new page has loaded.
  const [picked, setPicked] = useState<{ href: string; from: string } | null>(
    null,
  );
  // A new page (the tap arrived, or Back went to an older one): forget the tap, as in DashboardNav.
  const [seenHere, setSeenHere] = useState(here);
  if (here !== seenHere) {
    setSeenHere(here);
    setPicked(null);
  }
  const current = picked && picked.from === here ? picked.href : here;

  const all3: { title: string; items: Item[] }[] = [
    {
      title: "Arbete",
      items: [
        { href: "/dashboard", label: "Översikt", icon: LayoutGrid },
        {
          href: "/dashboard/jobb",
          label: "Jobb idag",
          icon: CalendarDays,
          count: counts.today,
        },
        {
          href: "/dashboard/kunder",
          label: "Kunder",
          icon: Users,
          count: counts.customers,
        },
        // Booking requests from the site, waiting for Bekräfta or Avböj (the Förfrågningar tab on Jobb).
        {
          href: "/dashboard/jobb?flik=forfragningar",
          label: "Inkorg",
          icon: Inbox,
          count: counts.requests,
          warn: (counts.requests ?? 0) > 0,
        },
      ],
    },
    {
      title: "Status",
      items: [
        {
          href: "/dashboard/jobb?status=confirmed&d=alla",
          label: "Bokade",
          icon: CircleDot,
          count: counts.booked,
        },
        {
          href: "/dashboard/jobb?status=in_progress&d=alla",
          label: "Pågår",
          icon: Timer,
          count: counts.ongoing,
        },
        {
          href: "/dashboard/jobb?flik=atgarda",
          label: "Åtgärda",
          icon: AlertTriangle,
          count: counts.late,
          warn: (counts.late ?? 0) > 0,
        },
      ],
    },
    {
      title: "Historik",
      items: [
        {
          href: "/dashboard/jobb?status=done&d=alla",
          label: "Klara",
          icon: CircleCheck,
        },
        {
          href: "/dashboard/jobb?status=cancelled&d=alla",
          label: "Avbokade",
          icon: Ban,
          count: counts.cancelled,
        },
      ],
    },
  ];
  // On the Kunder page the middle groups are about customers instead of jobs.
  const kunder: { title: string; items: Item[] } = {
    title: "Kunder",
    items: [
      { href: "/dashboard/kunder?f=abonnemang", label: "Abonnemang", icon: Repeat, count: counts.subscribed },
      { href: "/dashboard/kunder?f=engang", label: "Engång", icon: CircleAlert, count: counts.oneOff },
      { href: "/dashboard/kunder?f=forsenade", label: "Försenade", icon: AlertTriangle, count: counts.overdue, warn: (counts.overdue ?? 0) > 0 },
      { href: "/dashboard/kunder?f=pausade", label: "Pausade", icon: CirclePause, count: counts.paused },
    ],
  };
  // Under it: the abonnemang customers grouped by plan. A tap shows only that plan's customers on Kunder.
  const planer: { title: string; items: Item[] } = {
    title: "Planer",
    items: Object.keys(counts.plans ?? {}).map((plan) => ({
      href: `/dashboard/kunder?plan=${encodeURIComponent(plan)}`, // "Guld+" must stay "Guld+" in the address
      label: plan,
      icon: Award,
      count: counts.plans?.[plan],
    })),
  };
  // On Inställningar and the Ändringslogg the sidebar is about settings: its three groups, each part its own page
  // (the same list as the Inställningar page on a phone), instead of job and customer filters.
  const settings = pathname.startsWith("/dashboard/installningar") || pathname.startsWith("/dashboard/logg");
  const groups: { title: string; items: Item[] }[] = settings
    ? [all3[0], ...settingsMenu(admin)]
    : pathname.startsWith("/dashboard/kunder")
      ? [all3[0], kunder, ...(planer.items.length ? [planer] : [])]
      : all3;
  // The tree, filtered by the search field: a matching kommun or ort keeps everything under it,
  // otherwise only the matching streets stay.
  const words = fold(find.trim());
  const has = (name: string) => fold(name).includes(words);
  const filterKommun = (k: PlaceTree[number]["kommuner"][number]) =>
    has(k.kommun)
      ? k
      : {
          ...k,
          orter: k.orter
            .map((o) =>
              has(o.name)
                ? o
                : { ...o, streets: o.streets.filter((x) => has(x.name)) },
            )
            .filter((o) => o.streets.length > 0),
        };
  const tree = words
    ? areas
        .map((l) =>
          has(l.lan)
            ? l
            : {
                ...l,
                kommuner: l.kommuner
                  .map(filterKommun)
                  .filter((k) => k.orter.length > 0),
              },
        )
        .filter((l) => l.kommuner.length > 0)
    : areas;
  const street = (name: string) =>
    `/dashboard/jobb?q=${encodeURIComponent(name)}`;
  const all = groups.flatMap((g) => g.items);
  const active = all.some((i) => i.href === current) ? current : "";

  // "anna.berg@example.com" -> the user name "anna.berg". Initials from the real name when there is
  // one ("Anna Berg" -> "AB"), else from the user name ("anna.berg" -> "AB").
  const name = email.split("@")[0] ?? "";
  const initials = initialsOf(fullName || name, "G");

  return (
    <aside
      aria-label="Genvägar"
      className="sticky top-3 hidden h-[calc(100dvh-1.5rem)] w-72 shrink-0 flex-col gap-4 self-start overflow-y-auto px-5 py-6 lg:flex"
    >
      <div className="flex items-center gap-3 pb-1">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[var(--rail)] font-semibold text-[var(--rail-fg)] shadow-[0_0_0_3px_var(--raised),0_8px_16px_-8px_rgb(0_0_0/0.5)]">
          {initials}
        </span>
        <span className="flex min-w-0 flex-col">
          {/* The person's name on top, the user name under it. No name set yet: only the user name. */}
          <span className="truncate text-[17px] font-medium">
            {fullName || name || "Inloggad"}
          </span>
          {fullName && name && <span className="truncate text-sm text-fg-subtle">{name}</span>}
        </span>
      </div>

      <Segmented
        nav
        value={active}
        label="Sidomeny"
        pill="rounded-xl bg-raised shadow-[var(--card-shadow)]"
        className="relative flex flex-col"
      >
        {groups.map((g) => (
          <div
            key={g.title}
            className="flex flex-col gap-0.5 border-t border-edge pt-3 pb-3"
          >
            <span className="px-1 pb-1.5 text-sm text-fg-subtle">
              {g.title}
            </span>
            {g.items.map(({ href, label, icon: Icon, count, warn }) => (
              <Link
                key={href}
                data-seg
                href={href}
                aria-current={active === href ? "page" : undefined}
                onClick={(e) => {
                  setPicked({ href, from: here });
                  // Already on Kunder: a filter (Abonnemang, Engång, Guld ...) only changes the address. The list
                  // filters itself at once from ?f= and ?plan= (KundBrowser); asking the server would only reload
                  // the same customers (the slow part). A new tab or ctrl-click still opens the page as usual.
                  const kunder = href === "/dashboard/kunder" || href.startsWith("/dashboard/kunder?");
                  if (kunder && pathname === "/dashboard/kunder" && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
                    e.preventDefault();
                    window.history.pushState(null, "", href);
                  }
                }}
                className="press relative flex h-11 items-center gap-3 rounded-xl px-3 text-base"
              >
                <Icon size={18} strokeWidth={1.7} aria-hidden />
                <span className="flex-1">{label}</span>
                {/* A solid round badge with a bold number, like the count on "Att åtgärda" on Jobb.
                    28px: one and two digits both stay a circle. Something to do: orange with a white number. */}
                {count !== undefined && (
                  <span
                    className={`flex h-7 min-w-7 items-center justify-center rounded-full px-2 font-num text-[13px] leading-none font-extrabold tabular-nums ${
                      warn ? "bg-[var(--badge-amber)] text-[var(--on-badge)]" : "bg-fg/10 text-fg"
                    }`}
                  >
                    {count}
                  </span>
                )}
              </Link>
            ))}
          </div>
        ))}
      </Segmented>

      {/* Kunder per område: for the work pages, not for Inställningar and the log. */}
      {!settings && (
      <section
        aria-labelledby="areas"
        className="flex flex-col gap-2 border-t border-edge pt-3"
      >
        <span id="areas" className="px-1 text-sm text-fg-subtle">
          Kunder per område
        </span>
        {/* Enter opens Jobb searched on the words, like the search on the Jobb page. */}
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            if (find.trim().length >= 2) router.push(street(find.trim()));
          }}
        >
          <label className="flex h-10 items-center gap-2 rounded-xl bg-fg/5 px-3 text-fg-subtle shadow-[inset_0_1px_3px_rgb(0_0_0/0.12)]">
            <Search size={15} aria-hidden />
            <span className="sr-only">Sök kommun, ort eller gata</span>
            <input
              type="search"
              value={find}
              onChange={(e) => setFind(e.target.value)}
              placeholder="Sök kund"
              className="w-full bg-transparent text-[15px] text-fg outline-none placeholder:text-fg-subtle"
            />
          </label>
        </form>
        {/* One box per kommun. Inside: each ort (folds open), inside that: the streets. */}
        <ul className="flex flex-col gap-2">
          {tree.map((l) => (
            <Fragment key={l.lan}>
              {/* More than one län (the company has grown): a small heading above its kommuner. */}
              {tree.length > 1 && (
                <li className="flex items-baseline justify-between px-1 pt-2 text-xs tracking-wide text-fg-subtle uppercase">
                  {l.lan}
                  <span className="tabular-nums">{l.count}</span>
                </li>
              )}
              {l.kommuner.map((k) => (
                <li
                  key={k.kommun}
                  className="rounded-2xl border border-edge p-1.5"
                >
                  <details open className="group/k">
                    <summary className="flex h-9 cursor-pointer list-none items-center gap-2 rounded-lg px-2 hover:bg-fg/5 [&::-webkit-details-marker]:hidden">
                      <ChevronRight
                        size={14}
                        aria-hidden
                        className="text-fg-subtle transition-transform group-open/k:rotate-90"
                      />
                      <span className="flex-1 truncate text-[15px] font-medium">
                        {k.kommun}
                      </span>
                      <span className="text-xs text-fg-subtle tabular-nums">
                        {k.count}
                      </span>
                    </summary>
                    {/* "Helsingborg" kommun with only the ort "Helsingborg": no need to show the same name twice,
                    the streets come straight under the kommun. */}
                    {k.orter.length === 1 &&
                    k.orter[0].name.toLowerCase() === k.kommun.toLowerCase() ? (
                      <ul className="flex flex-col gap-0.5 pb-1">
                        {k.orter[0].streets.map((x) => (
                          <li key={x.name}>
                            <StreetRow x={x} indent="pl-8" />
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <ul className="flex flex-col gap-0.5 pb-1">
                        {k.orter.map((o) => (
                          // key with the search: while searching every ort opens, after it they fold back.
                          <li key={`${o.name}|${!!words}`}>
                            {/* A kommun with one ort shows its streets at once. */}
                            <details
                              open={!!words || k.orter.length === 1}
                              className="group/o"
                            >
                              <summary className="flex h-9 cursor-pointer list-none items-center gap-2 rounded-lg px-2 hover:bg-fg/5 [&::-webkit-details-marker]:hidden pl-5">
                                <ChevronRight
                                  size={13}
                                  aria-hidden
                                  className="text-fg-subtle transition-transform group-open/o:rotate-90"
                                />
                                <Folder
                                  size={15}
                                  strokeWidth={1.7}
                                  aria-hidden
                                  className="text-fg-subtle"
                                />
                                <span className="flex-1 truncate text-[15px]">
                                  {o.name}
                                </span>
                                <span className="text-xs text-fg-subtle tabular-nums">
                                  {o.count}
                                </span>
                              </summary>
                              <ul className="flex flex-col gap-0.5">
                                {o.streets.map((x) => (
                                  <li key={x.name}>
                                    <StreetRow x={x} indent="pl-[3.25rem]" />
                                  </li>
                                ))}
                              </ul>
                            </details>
                          </li>
                        ))}
                      </ul>
                    )}
                  </details>
                </li>
              ))}
            </Fragment>
          ))}

          {tree.length === 0 && (
            <li className="rounded-2xl border border-edge px-3 py-3 text-sm text-fg-muted">
              {areas.length === 0 ? "Inga kunder än." : "Inget matchar."}
            </li>
          )}
        </ul>
      </section>
      )}
    </aside>
  );
}

// One street under "Kunder per område": it opens and lists who lives there; a tap on a name opens that customer
// on Kunder, picked out in the list (there an address can be added, for "Utan adress").
type Street = PlaceTree[number]["kommuner"][number]["orter"][number]["streets"][number];
function StreetRow({ x, indent }: { x: Street; indent: string }) {
  return (
    <details className="group/s">
      <summary className={`flex h-9 cursor-pointer list-none items-center gap-2 rounded-lg pr-2 ${indent} text-[15px] hover:bg-fg/5 [&::-webkit-details-marker]:hidden`}>
        <span className={`flex-1 truncate ${x.name === NO_STREET ? "text-fg-muted italic" : ""}`}>{x.name}</span>
        <ChevronRight size={13} aria-hidden className="text-fg-subtle transition-transform group-open/s:rotate-90" />
        <span className="text-xs text-fg-subtle tabular-nums">{x.count}</span>
      </summary>
      <ul className="flex flex-col gap-0.5">
        {(x.people ?? []).map((p) => (
          <li key={p.id}>
            {/* scroll={false}: Next.js would jump to the top first; Kunder slides from where you are to the row. */}
            <Link href={`/dashboard/kunder?k=${p.id}`} scroll={false} className={`flex h-9 items-center rounded-lg pr-2 ${indent} text-[15px] hover:bg-fg/5`}>
              <span className="truncate pl-4">{p.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}
