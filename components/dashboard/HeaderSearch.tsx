"use client";
// @map The search in a page header, top right: Översikt and Jobb (search every job), Kunder (filter the customers).
// Not in use: only a magnifier button (no big field when nobody searches).
// Tap it: the field opens on the title's own line, growing left into the free room beside the title (up, not
// down below the tabs). Only when that line has less than 160 px left does it wrap to a line of its own.
// Left empty, it folds back to the magnifier. The + next to it stays at the right.
// The parent <header> must have the class "@container/head".
// Enter sends ?q=... to `action`, a plain form, so it works before JavaScript has loaded too.
// live (Kunder): every key writes ?q= in the address bar at once, and the page filters as you type.

import { useRef, useState } from "react";
import { Search, X } from "lucide-react";

type Props = {
  action: string; // the page that shows the results
  q: string; // the words searched now
  label: string; // the field's name for screen readers, "Sök i alla jobb"
  placeholder: string;
  hidden?: Record<string, string>; // more fields sent along (Jobb: the month shown)
  live?: boolean;
};

export default function HeaderSearch({ action, q, label, placeholder, hidden = {}, live = false }: Props) {
  // Open from the start when the page already shows a search.
  const [open, setOpen] = useState(q.length > 0);
  const input = useRef<HTMLInputElement>(null);
  // A new search from somewhere else (a street in the sidebar): open the field again.
  // Set while drawing (the React way to follow a prop), no effect needed.
  const [lastQ, setLastQ] = useState(q);
  if (q !== lastQ) {
    setLastQ(q);
    if (q) setOpen(true);
  }

  return (
    <>
      <form
        action={action}
        role="search"
        // live: the words are already in the address bar, Enter must not load the page again.
        onSubmit={live ? (e) => e.preventDefault() : undefined}
        // Leaving the field (not just moving inside the form) with nothing typed folds it again.
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget) && !input.current?.value) setOpen(false);
        }}
        className={`flex min-w-0 ${
          open ? "grow basis-40 @2xl/head:min-w-[220px] @2xl/head:basis-0" : "ml-auto"
        }`}
      >
        {Object.entries(hidden).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}

        {/* Folded: the magnifier only, on every screen. */}
        {!open && (
          <button
            type="button"
            aria-label={label}
            onClick={() => {
              setOpen(true);
              // Wait one frame for the field to exist, then put the cursor in it.
              requestAnimationFrame(() => input.current?.focus());
            }}
            className="press flex size-11 items-center justify-center rounded-[12px] border border-dashed border-edge-strong text-fg-muted hover:text-fg"
          >
            <Search size={18} aria-hidden />
          </button>
        )}

        <label
          className={`h-11 w-full items-center gap-2 rounded-[12px] border border-dashed border-edge-strong px-3 text-fg-subtle focus-within:border-solid focus-within:border-fg-subtle ${
            open ? "flex" : "hidden"
          }`}
        >
          <Search size={16} aria-hidden />
          <span className="sr-only">{label}</span>
          <input
            ref={input}
            // key: a new ?q= gives a fresh field showing the new words (defaultValue is only read once).
            key={q}
            type="search"
            name="q"
            defaultValue={q}
            placeholder={placeholder}
            onChange={
              live
                ? (e) => {
                    // Keep the other choices in the address bar, change only q. The page follows it.
                    const next = new URLSearchParams(window.location.search);
                    if (e.target.value) next.set("q", e.target.value);
                    else next.delete("q");
                    const s = next.toString();
                    window.history.replaceState(null, "", s ? `?${s}` : window.location.pathname);
                  }
                : undefined
            }
            className="w-full min-w-0 bg-transparent text-fg outline-none placeholder:text-fg-subtle [&::-webkit-search-cancel-button]:hidden"
          />
          {/* × : stop searching. The words go, the page shows everything again and the field folds back to the
              magnifier, so a search left over (one that came from a link) never keeps the field long. */}
          <button
            type="button"
            aria-label="Rensa sökningen"
            title="Rensa"
            onClick={(e) => {
              const form = e.currentTarget.form;
              if (input.current) input.current.value = "";
              setOpen(false);
              if (live) {
                const next = new URLSearchParams(window.location.search);
                next.delete("q");
                const s = next.toString();
                window.history.replaceState(null, "", s ? `?${s}` : window.location.pathname);
              } else if (q) form?.requestSubmit(); // the results on the page came from ?q=: load it without
            }}
            className="press -mr-1 flex size-8 shrink-0 items-center justify-center rounded-lg text-fg-subtle hover:text-fg"
          >
            <X size={16} aria-hidden />
          </button>
        </label>
      </form>
    </>
  );
}
