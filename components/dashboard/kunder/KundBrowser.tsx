"use client";
// @map The customer list on the Kunder page: filter chips with counts, a search field, the list,
// and the chosen customer's details. Wide page: details in a column on the right.
// Narrow page (phone): a tap opens the details in a sheet from the bottom.
// Filter, plan, search and the chosen customer are kept in the address bar (?f= ?plan= ?q= ?k=), so F5 keeps them.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CalendarDays, X } from "lucide-react";
import SheetFrame, { CloseButton } from "@/components/dashboard/SheetFrame";
import FilterChips from "@/components/dashboard/FilterChips";
import { useSheet } from "@/components/dashboard/useSheet";
import KundDetail, { StateBadge, dayText } from "@/components/dashboard/kunder/KundDetail";
import { FILTERS, FILTER_LABEL, inFilter, inPlan, type Customer, type Filter } from "@/lib/customers";
import { matches } from "@/lib/fold";

// initialPlan: one abonnemang plan (Guld, Silver, Brons) from the sidebar, or null for every customer.
// admin: the logged in person may take a customer away (Ta bort kund in KundDetail).
type Props = { customers: Customer[]; today: string; initialFilter: Filter; initialPlan: string | null; initialQuery: string; initialId: string | null; admin: boolean };

// A dot in the hue of each group's tag (Aktiv, Engång, Försenad, Pausad), like the status chips on Jobb. Alla has none.
const FILTER_DOT: Record<Filter, string | undefined> = {
  alla: undefined,
  abonnemang: "bg-[var(--dot-jade)]",
  engang: "bg-[var(--dot-amethyst)]",
  forsenade: "bg-[var(--dot-amber)]",
  pausade: "bg-[var(--dot-sapphire)]",
};

export default function KundBrowser({ customers, today, initialFilter, initialPlan, initialQuery, initialId, admin }: Props) {
  const [filter, setFilter] = useState<Filter>(initialFilter);
  const [plan, setPlan] = useState<string | null>(initialPlan);
  const [q, setQ] = useState(initialQuery);
  const [chosen, setChosen] = useState<string | null>(initialId);
  const [sheet, setSheet] = useState(false); // phones: is the details sheet open?
  // A link with a new ?f= or ?plan= (from the sidebar): follow the address bar, not the props. The props stay the
  // same when the sidebar links to the filter the page was opened with, even after a chip changed it here.
  // Set while drawing, no effect needed. The chips write the address bar too (below), so they agree with it.
  // The search words come the same way: the search in the page header (HeaderSearch) writes ?q= as you type.
  const params = useSearchParams();
  const urlF = params.get("f") ?? "alla";
  const urlPlan = params.get("plan");
  const urlQ = params.get("q") ?? "";
  const [seen, setSeen] = useState(`${urlF}|${urlPlan}|${urlQ}`);
  if (`${urlF}|${urlPlan}|${urlQ}` !== seen) {
    setSeen(`${urlF}|${urlPlan}|${urlQ}`);
    setFilter((FILTERS as readonly string[]).includes(urlF) ? (urlF as Filter) : "alla");
    setPlan(urlPlan && urlPlan.length <= 30 ? urlPlan : null);
    setQ(urlQ);
  }
  // A link with a new ?k= (a name under "Utan adress" in the sidebar) opens that customer, also when Kunder is
  // already open. Only a customer given is followed: a link without ?k= keeps the one chosen here.
  const urlK = params.get("k");
  const [seenK, setSeenK] = useState(urlK);
  if (urlK !== seenK) {
    setSeenK(urlK);
    if (urlK) setChosen(urlK);
  }
  // Bring that customer's row into view (a long list), sliding from where the page is now (the sidebar's link
  // does not jump to the top first): only scrolls when the row is not already on screen.
  useEffect(() => {
    if (urlK) document.getElementById(`kund-${urlK}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [urlK]);

  // Keep the address bar in step, without loading the page again.
  useEffect(() => {
    const p = new URLSearchParams();
    if (filter !== "alla") p.set("f", filter);
    if (plan) p.set("plan", plan);
    if (q) p.set("q", q);
    if (chosen) p.set("k", chosen);
    const s = p.toString();
    window.history.replaceState(null, "", s ? `?${s}` : window.location.pathname);
  }, [filter, plan, q, chosen]);

  // Name, address, postcode, ort, e-mail, phone, personnummer (10 or 12 digits) or kundnummer.
  const shown = useMemo(
    () =>
      customers.filter(
        (c) =>
          inFilter(c, filter) &&
          (!plan || inPlan(c, plan)) &&
          matches(q, [c.name, c.address, c.postal, c.city, c.email], [c.phone, c.personnummer, c.postal, String(c.no ?? "")]),
      ),
    [customers, filter, plan, q],
  );
  // PC: with nothing chosen yet, show the first customer in the list.
  const current = customers.find((c) => c.id === chosen) ?? shown[0] ?? null;
  const closeSheet = useCallback(() => setSheet(false), []);
  // A customer taken away (Ta bort kund): close the phone sheet and forget the choice, so no other customer
  // slides into its place unasked.
  const removed = useCallback(() => {
    setSheet(false);
    setChosen(null);
  }, []);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <FilterChips
          label="Visa kunder"
          value={filter}
          chips={FILTERS.map((f) => ({
            value: f,
            label: FILTER_LABEL[f],
            count: customers.filter((c) => inFilter(c, f)).length,
            dot: FILTER_DOT[f],
          }))}
          // Another filter shows all plans again.
          onPick={(f) => {
            setFilter(f as Filter);
            setPlan(null);
          }}
        />
        {/* The plan picked in the sidebar (Planer): shown, and taken away again with the cross. */}
        {plan && (
          <button
            type="button"
            onClick={() => setPlan(null)}
            aria-label={`Plan ${plan}: visa alla igen`}
            className="press flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-accent px-4 text-on-accent"
          >
            {plan}
            <X size={15} aria-hidden />
          </button>
        )}
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 @4xl/main:grid-cols-[minmax(0,1fr)_minmax(320px,380px)]">
        <ul className="flex flex-col gap-2.5">
          {shown.map((c) => {
            const on = current?.id === c.id;
            // Only what the tag on the right does not already say: the plan of a running abonnemang
            // (the tag says Aktiv, Pausad ...), nothing for Engång (the tag says it). And the next visit's day only.
            const plan = c.sub && c.sub.status !== "cancelled" ? c.sub.plan : "";
            const nextText = c.next ? dayText(c.next) : "Ej bokad";
            return (
              <li key={c.id} id={`kund-${c.id}`} className="scroll-my-4">
                <button
                  type="button"
                  aria-current={on ? "true" : undefined}
                  onClick={(e) => {
                    setChosen(c.id);
                    // Narrow page: there is no right column, so open the sheet.
                    const main = e.currentTarget.closest("main");
                    if (!main || main.offsetWidth < 896) setSheet(true);
                  }}
                  className={`press flex w-full items-center gap-4 rounded-2xl border bg-surface px-4 py-3.5 text-left md:px-5 ${
                    // The chosen customer stands out (easy to find after a tap on a name in the sidebar).
                    on ? "border-[var(--accent)] bg-raised ring-2 ring-[var(--accent)]/25" : "border-edge hover:bg-raised"
                  }`}
                >
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-fg/5 text-sm font-semibold">{c.initials}</span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    {/* One line. The plan column is only a letter, so the name has the room it needs. */}
                    <span className="truncate text-lg">{c.name}</span>
                    <span className="truncate text-sm text-fg-muted">
                      {c.address}
                      {/* Narrow: no room for the plan's own column, so it follows the address. */}
                      {plan && <span className="@lg/main:hidden">{c.address ? " · " : ""}{plan}</span>}
                    </span>
                  </span>
                  {/* The plan: only its first letter (G, S, B) in a small round tag, the whole name on hover and
                      for screen readers. Only on rows with a plan: without one the name and the address get that
                      room too. The calendar column keeps its fixed width, so the tags still stand in one line. */}
                  {plan && (
                    <span
                      title={plan}
                      aria-label={`Plan: ${plan}`}
                      className="hidden size-8 shrink-0 items-center justify-center rounded-full bg-fg/5 text-sm font-semibold @lg/main:flex"
                    >
                      {plan.charAt(0).toUpperCase()}
                    </span>
                  )}
                  {/* The next visit: a small calendar instead of the word "Nästa" on every row. */}
                  {/* A fixed width, left-aligned: the calendars stand in one straight column whatever the text is. */}
                  <span aria-label={`Nästa besök: ${nextText}`} className="hidden w-24 shrink-0 items-center gap-1.5 @lg/main:flex">
                    <CalendarDays size={14} aria-hidden className="text-fg-subtle" />
                    <span className={c.next ? "" : "text-fg-subtle"}>{nextText}</span>
                  </span>
                  <StateBadge state={c.state} />
                </button>
              </li>
            );
          })}
          {shown.length === 0 && (
            <li className="rounded-2xl border border-edge bg-surface p-8 text-center text-fg-muted">
              {customers.length === 0 ? "Inga kunder än." : "Ingen kund matchar."}
            </li>
          )}
        </ul>

        {/* PC: the details stay next to the list. */}
        {current && (
          <aside aria-labelledby="kund-title" className="sticky top-5 hidden rounded-2xl border border-edge bg-surface p-6 @4xl/main:block">
            <KundDetail key={current.id} c={current} today={today} admin={admin} onRemoved={removed} />
          </aside>
        )}
      </div>

      {sheet && current && (
        <Sheet onClose={closeSheet}>
          <KundDetail key={current.id} c={current} today={today} admin={admin} onRemoved={removed} />
        </Sheet>
      )}
    </div>
  );
}

// Phones: the details in a sheet from the bottom. The X, drag down, tap outside or Esc to close.
function Sheet({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  const { sheet, backdrop, dismiss } = useSheet(onClose); // useSheet also closes it on Esc
  // The keyboard and screen readers start inside the sheet, on its close button (as Ny bokning and the job card).
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => closeRef.current?.focus(), []);
  return (
    // A wide window with a narrow page (the sidebar takes room) slides it in from the right: the frame follows.
    <SheetFrame labelledBy="kund-title" sheet={sheet} backdrop={backdrop} onDismiss={dismiss}>
      {/* -mt-11: the X up on the handle's line (a phone), so the customer starts higher. PC has no handle. */}
      <div className="-mt-11 flex justify-end md:mt-0">
        <CloseButton ref={closeRef} onClick={dismiss} />
      </div>
      {children}
    </SheetFrame>
  );
}
