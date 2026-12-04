"use client";
// @map Prislista on Inställningar: the price per window kind in tabs (parts of the house, before RUT), each kind
// with its own deduction share (none, 30 or 50 %). Closed (read only) until the pencil (Ändra). Then change a name, a price or the RUT,
// add a row with "+ Ny rad".
// Övrigt is its own tab: rows without a price (the amount is typed for each job), each a Tillägg or a Rabatt,
// with its own RUT. The settings button (top right corner) edits the tabs themselves: rename, "utan fönsterram"
// on or off, remove a tab (with its rows, after a question) or one row (a bin on each), and "+ Ny flik";
// Resa and Övrigt stay as they are.
// Spara or Avbryt. Saved by savePriceList (actions.ts next to it).

import { Fragment, useActionState, useState, useTransition } from "react";
import { Info, Plus, Settings2, FilePenLine, Trash2 } from "lucide-react";
import { savePriceList } from "@/app/dashboard/installningar/actions";
import type { FormState } from "@/app/dashboard/actions";
import Choice from "@/components/dashboard/booking/Choice";
import Switch from "@/components/dashboard/Switch";
import FilterChips from "@/components/dashboard/FilterChips";
import { PullHandle, usePullOpen } from "@/components/dashboard/PullOpen";
import { FIXED_TABS, OTHER, RUT_PERCENTS, TRAVEL, percentOf, type PriceItem } from "@/lib/pricing";
import { ZONE_PLACES } from "@/lib/travel";

const initial: FormState = { ok: false, message: "" };
const field = "h-11 w-full min-w-0 rounded-xl border border-edge-strong bg-canvas px-2.5 text-base";
// A row's first line: name, price, inside price (each with "kr" in the field), Visa. The second line: the RUT.
// The last column is the switch's own width (46px), so a heading above it lines up with every row.
const line = "grid grid-cols-[minmax(0,1fr)_5.25rem_5.25rem_2.875rem] items-center gap-3";
// Wide card (the web, from 40rem = 640px): the two lines become one row of a grid: name, price, inside price, RUT, Visa.
// The first line's box steps aside (contents), so its fields sit straight in that grid.
const wide = "@min-[40rem]/rows:grid @min-[40rem]/rows:grid-cols-[minmax(0,1fr)_5.25rem_5.25rem_16rem_2.875rem] @min-[40rem]/rows:items-center @min-[40rem]/rows:gap-3";
// The deduction share: one row of buttons (the share only, no RUT or ROT name). Övrigt also has Rabatt (taken off before RUT, so no RUT of its own).
const RUT_CHOICES = [...RUT_PERCENTS.map((p) => ({ value: String(p), text: `${p} %` })), { value: "0", text: "Inget" }];
const OTHER_CHOICES = [...RUT_CHOICES, { value: "rabatt", text: "Rabatt" }];
// The settings page also loads hidden rows, so they can be shown again.
type Item = PriceItem & { active: boolean };
// A tab as saved, and as it is being edited. key: the saved name, or "new:1" for a tab made now.
type SavedTab = { name: string; frames: boolean };
type Tab = { key: string; name: string; frames: boolean; remove: boolean };

const toTabs = (saved: SavedTab[]): Tab[] => saved.map((t) => ({ key: t.name, name: t.name, frames: t.frames, remove: false }));

export default function PriceList({ items, tabs: savedTabs }: { items: Item[]; tabs: SavedTab[] }) {
  const [state, formAction, pending] = useActionState(savePriceList, initial);
  const [, startTransition] = useTransition();
  // Closed by default, so a price is not changed by a slip of the thumb. A good save closes it again.
  const [editing, setEditing] = useState(false);
  // The settings button (more choices): the tab names and settings can be changed, and rows removed.
  const [editTabs, setEditTabs] = useState(false);
  const [tabs, setTabs] = useState(() => toTabs(savedTabs));
  // The empty new rows each tab shows, by a key each (so one can be taken away again).
  // After a good save they are real rows, so the empty ones go.
  const [added, setAdded] = useState<Record<string, number[]>>({});
  const [made, setMade] = useState(0); // new tabs and new rows made so far, for their keys
  // Saved rows taken away with the bin (settings mode). Gone from the list when Spara is pressed.
  const [removed, setRemoved] = useState<number[]>([]);

  const close = () => {
    setEditing(false);
    setEditTabs(false);
    setTabs(toTabs(savedTabs));
    setAdded({});
    setRemoved([]);
  };
  // After a good save the page gets the saved tabs and rows: start again from them.
  const [seen, setSeen] = useState(state);
  if (state !== seen) {
    setSeen(state);
    if (state.ok) close();
  }
  // A new save brings new tabs from the server (renamed, new ones): follow them while not editing.
  const [seenTabs, setSeenTabs] = useState(savedTabs);
  if (savedTabs !== seenTabs) {
    setSeenTabs(savedTabs);
    if (!editing) setTabs(toTabs(savedTabs));
  }

  const rowsOf = (key: string) => items.filter((i) => i.section === key);
  const setTab = (key: string, change: Partial<Tab>) => setTabs((all) => all.map((t) => (t.key === key ? { ...t, ...change } : t)));

  if (!editing) return <PriceView items={items} tabs={savedTabs} saved={state.ok ? state.message : ""} onEdit={() => setEditing(true)} />;

  // New tabs go before Övrigt and Resa, which always stay last.
  const addTab = () => {
    const key = `new:${made + 1}`;
    setMade((n) => n + 1);
    setTabs((all) => {
      const at = all.findIndex((t) => FIXED_TABS.includes(t.key));
      const tab = { key, name: "", frames: true, remove: false };
      return at < 0 ? [...all, tab] : [...all.slice(0, at), tab, ...all.slice(at)];
    });
  };

  return (
    <form
      className="flex flex-col gap-5"
      // Sent by hand so a refused save keeps what was typed.
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => formAction(data));
      }}
    >
      {/* Saved rows taken away with the bin: the server deletes them on Spara. */}
      {removed.map((id) => (
        <input key={id} type="hidden" name="remove_row" value={id} />
      ))}
      {/* One line: what the prices are (or, while changing, what can be done), and the settings button for the tabs. */}
      <div className="flex items-center gap-3">
        <span className="text-sm text-fg-muted">{editTabs ? "Byt namn på flikar eller ta bort rader." : "Pris per fönster, före avdrag."}</span>
        <button
          type="button"
          onClick={() => setEditTabs((v) => !v)}
          aria-pressed={editTabs}
          aria-label="Ändra flikar"
          title="Ändra flikar"
          className={`press ml-auto flex size-11 shrink-0 items-center justify-center rounded-xl border ${
            editTabs ? "border-accent bg-accent text-on-accent" : "border-edge-strong text-fg-muted hover:text-fg"
          }`}
        >
          <Settings2 size={18} aria-hidden />
        </button>
      </div>

      {tabs.map((t) => {
        const travel = t.key === TRAVEL;
        const other = t.key === OTHER;
        // Resa and Övrigt: the app needs them by their name, so they cannot be renamed or removed.
        const fixed = FIXED_TABS.includes(t.key);
        const saved = t.key.startsWith("new:") ? [] : rowsOf(t.key).filter((i) => !removed.includes(i.id));
        const fresh = added[t.key] ?? [];
        // Taking a tab away takes its rows with it: ask first when it has rows (old jobs keep their own copy).
        const removeTab = () => {
          const rows = saved.length + fresh.length;
          const ask = `Ta bort fliken ${t.name || "(utan namn)"} och dess ${rows} rader? Gamla jobb behåller sina priser.`;
          if (rows && !window.confirm(ask)) return;
          setTab(t.key, { remove: true });
        };
        // Every tab sends its four fields, also a removed one (so the server knows to remove it).
        const fields = (
          <>
            <input type="hidden" name="tab_key" value={t.key} />
            <input type="hidden" name="tab_frames" value={t.frames ? "1" : "0"} />
            <input type="hidden" name="tab_remove" value={t.remove ? "1" : "0"} />
            {/* The name is a hidden field unless the tabs are being edited (then it is the text field below). */}
            {(t.remove || !editTabs || fixed) && <input type="hidden" name="tab_name" value={t.name} />}
          </>
        );
        if (t.remove) return <div key={t.key}>{fields}</div>;
        return (
          // A div with role="group", not a fieldset: Chrome and Edge lay a fieldset out their own way, and the
          // container query inside it (one line on a computer) then left the rows 0 px tall until the page
          // was drawn again (seen after turning the settings mode off). Screen readers read a group the same way.
          // Settings mode: one grey box around the whole tab (its name, its rows and Ny rad), so it is clear
          // what belongs to the tab that is being renamed or removed.
          <div
            key={t.key}
            role="group"
            aria-label={t.name || "Ny flik"}
            className={`flex min-w-0 flex-col gap-2 ${editTabs && !fixed ? "rounded-2xl bg-raised p-3" : ""}`}
          >
            {fields}
            {editTabs && !fixed ? (
              // Editing the tab itself: its name, "utan fönsterram", and remove (with its rows, after a question).
              <div className="flex flex-col gap-2 pb-1">
                <div className="flex items-center gap-2">
                  <input
                    name="tab_name"
                    value={t.name}
                    onChange={(e) => setTab(t.key, { name: e.currentTarget.value })}
                    placeholder="Fliken heter ..."
                    aria-label="Flikens namn"
                    maxLength={40}
                    className={`${field} font-semibold`}
                  />
                  <button
                    type="button"
                    onClick={removeTab}
                    aria-label={`Ta bort fliken ${t.name}`}
                    title="Ta bort fliken och dess rader"
                    className="press flex size-11 shrink-0 items-center justify-center rounded-xl text-fg-muted hover:text-warn"
                  >
                    <Trash2 size={18} aria-hidden />
                  </button>
                </div>
                <label className="flex items-center gap-2.5 text-sm">
                  <input
                    type="checkbox"
                    checked={t.frames}
                    onChange={(e) => setTab(t.key, { frames: e.currentTarget.checked })}
                    className="size-5 accent-[var(--accent)]"
                  />
                  Utan fönsterram (−20 %) gäller här
                </label>
              </div>
            ) : (
              <h3 className="mb-1 font-semibold">
                {t.name}
                {fixed && editTabs && <span className="ml-2 text-sm font-normal text-fg-subtle">(kan inte ändras)</span>}
              </h3>
            )}
            {/* rows: the container the rows measure, so they are one line when the card is wide enough. */}
            <div className="@container/rows flex flex-col divide-y divide-edge rounded-[14px] border border-edge bg-surface px-3">
              {/* Column headings, in the same columns as the fields below (the fields themselves only say "kr").
                  On a phone RUT has its own line under each row, so it gets no heading there. */}
              <div aria-hidden className={`flex items-center gap-3 pt-2.5 pb-1.5 text-xs text-fg-muted ${wide}`}>
                <span className={`min-w-0 flex-1 truncate ${other ? "@min-[40rem]/rows:col-span-2" : ""}`}>
                  {other ? "Namn · beloppet skrivs vid bokningen" : travel ? "Zon" : "Typ"}
                </span>
                {!other && <span className="w-[5.25rem] shrink-0">Pris</span>}
                {!other && <span className="w-[5.25rem] shrink-0">{travel ? "" : "Invändigt +"}</span>}
                {!travel && (
                  <span className={`hidden @min-[40rem]/rows:block ${other ? "@min-[40rem]/rows:col-start-3" : "@min-[40rem]/rows:col-start-4"}`}>Avdrag</span>
                )}
                {/* Settings mode shows a bin there, not the switch. */}
                <span className="w-[2.875rem] shrink-0 text-center @min-[40rem]/rows:col-start-5">{editTabs || travel ? "" : "Visa"}</span>
              </div>
              {/* In settings mode every row has a bin: a saved row goes when Spara is pressed, a new one at once. */}
              {/* A saved row asks first (old jobs keep their own copy); an empty new row just goes. */}
              {saved.map((i) => (
                <Row
                  key={i.id}
                  tab={t.key}
                  item={i}
                  onRemove={
                    editTabs && !travel
                      ? () => window.confirm(`Ta bort raden ${i.name}? Gamla jobb behåller sina priser.`) && setRemoved((r) => [...r, i.id])
                      : undefined
                  }
                />
              ))}
              {fresh.map((k) => (
                <Row
                  key={k}
                  tab={t.key}
                  onRemove={editTabs ? () => setAdded((a) => ({ ...a, [t.key]: fresh.filter((x) => x !== k) })) : undefined}
                />
              ))}
              {!saved.length && !fresh.length && <p className="py-3 text-sm text-fg-subtle">Inga rader än.</p>}
            </div>
            {/* Resa has three fixed zones (lib/travel.ts): no new rows there, and a note on which places they are. */}
            {travel && <ZoneInfo />}
            {!travel && (
              <button
                type="button"
                onClick={() => {
                  setMade((n) => n + 1);
                  setAdded((a) => ({ ...a, [t.key]: [...(a[t.key] ?? []), made + 1] }));
                }}
                className="press flex h-10 items-center gap-1.5 self-start rounded-full px-2 text-sm font-semibold text-accent hover:bg-fg/5"
              >
                <Plus size={16} aria-hidden /> Ny rad
              </button>
            )}
          </div>
        );
      })}

      {editTabs && (
        <button
          type="button"
          onClick={addTab}
          className="press flex h-11 items-center justify-center gap-1.5 rounded-xl border border-dashed border-edge-strong font-semibold text-accent hover:bg-fg/5"
        >
          <Plus size={18} aria-hidden /> Ny flik
        </button>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={close} className="press h-11 rounded-xl border border-edge-strong px-5 hover:bg-fg/5">
          Avbryt
        </button>
        <button type="submit" disabled={pending} className="press h-11 rounded-xl bg-accent px-5 font-semibold text-on-accent disabled:opacity-50">
          {pending ? "Sparar..." : "Spara"}
        </button>
        <p aria-live="polite" className={state.ok ? "text-success" : "text-warn"}>
          {state.message}
        </p>
      </div>
    </form>
  );
}

// One kind of window (or an Övrigt row, or the travel fee), in two lines:
// 1. name, price, inside price (empty: only cleaned outside), Visa; 2. the RUT as one row of buttons.
// Övrigt has no price (it is typed for each job) and its buttons also offer Rabatt. The travel fee has no RUT.
// Every row sends one value of each field (hidden ones where nothing is shown), so the columns stay in line.
// tab: its tab's key (the saved name, or "new:1"); the server turns it into the tab's saved name.
// onRemove: settings mode, a bin in the place of the Visa switch.
function Row({ tab, item, onRemove }: { tab: string; item?: Item; onRemove?: () => void }) {
  const travel = tab === TRAVEL;
  const other = tab === OTHER;
  const name = item?.name || "ny rad";
  // One choice for the deduction: "50" (RUT), "30" (ROT), "0" (none), or in Övrigt "rabatt". A new row starts at 50.
  const [choice, setChoice] = useState(
    item?.discount ? "rabatt" : item && !item.rut ? "0" : String(item?.rut_percent ?? 50),
  );
  // Unticked: hidden from Ny bokning and abonnemang (old jobs keep their copy). Switch on again to show it.
  const [active, setActive] = useState(item?.active ?? true);
  // 0 shows nothing (an empty field; the server saves it as 0, or for Invändigt as "not cleaned inside").
  const money = (field: "price_out" | "price_in", label: string) => (
    <span className="relative">
      <input
        name={field}
        defaultValue={item?.[field] || ""}
        inputMode="numeric"
        placeholder=""
        aria-label={`${label}, ${name}`}
        onBlur={(e) => {
          if (e.currentTarget.value.trim() !== "" && Number(e.currentTarget.value) === 0) e.currentTarget.value = "";
        }}
        className="h-11 w-full min-w-0 rounded-xl border border-edge-strong bg-canvas pr-8 pl-2 text-right text-base tabular-nums"
      />
      <span aria-hidden className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-sm text-fg-muted">
        kr
      </span>
    </span>
  );
  return (
    <div className={`flex flex-col gap-2 py-3 ${wide} ${active ? "" : "opacity-55"}`}>
      <input type="hidden" name="active" value={active ? "1" : "0"} />
      <input type="hidden" name="id" value={item?.id ?? ""} />
      <input type="hidden" name="section" value={tab} />
      <input type="hidden" name="rut" value={travel || choice === "rabatt" ? "0" : choice} />
      <input type="hidden" name="discount" value={choice === "rabatt" ? "1" : "0"} />
      <div className={`${other ? "flex items-center gap-3" : line} @min-[40rem]/rows:contents`}>
        <input
          name="name"
          defaultValue={item?.name ?? ""}
          placeholder={other ? "Till exempel Material" : "Namn"}
          aria-label={`Namn, ${name}`}
          maxLength={80}
          // Övrigt has no prices: on one line its name takes the price column, its RUT the inside-price column.
          className={`${field} ${other ? "flex-1 @min-[40rem]/rows:col-span-2" : ""}`}
        />
        {other ? (
          <>
            <input type="hidden" name="price_out" value="0" />
            <input type="hidden" name="price_in" value="" />
          </>
        ) : (
          <>
            {money("price_out", "Pris")}
            {/* The travel fee has no inside price: an empty cell keeps its Visa switch in the Visa column. */}
            {travel ? (
              <>
                <input type="hidden" name="price_in" value="" />
                <span aria-hidden />
              </>
            ) : (
              money("price_in", "Invändigt")
            )}
          </>
        )}
        {/* Always last: on one line after the RUT (the travel fee has none, so its place stays empty).
            Settings mode: the bin takes the switch's place (Visa keeps its value in the hidden field). */}
        {/* w-[2.875rem]: the same column width in every tab (Övrigt too), so the switches line up. */}
        <span className="flex w-[2.875rem] shrink-0 justify-center @min-[40rem]/rows:col-start-5 @min-[40rem]/rows:row-start-1">
          {onRemove ? (
            <button
              type="button"
              onClick={onRemove}
              aria-label={`Ta bort ${name}`}
              title="Ta bort raden"
              className="press flex size-11 shrink-0 items-center justify-center rounded-xl text-fg-muted hover:text-warn"
            >
              <Trash2 size={18} aria-hidden />
            </button>
          ) : travel ? null : (
            // No switch for a Resa zone: it is always shown (lib/pricing.ts, parsePriceRows); 0 kr means no fee.
            <Switch checked={active} onChange={setActive} label={`Visa ${name} i bokningen`} />
          )}
        </span>
      </div>
      {!travel && (
        // One line of buttons, each as wide as its word plus an equal share of the room left.
        // Övrigt has four (with Rabatt): the whole line. The other tabs have three, the same size as Övrigt's, so
        // their bar ends where Övrigt's "Inget" ends: 75 % of the line less 6.7px (Rabatt's button and its gap,
        // worked out from the buttons' own widths at 13px bold, checked at 280, 320 and 400px wide).
        // On a computer each sits in its own column instead.
        <div
          className={`@min-[40rem]/rows:row-start-1 ${
            other ? "w-full @min-[40rem]/rows:col-span-2 @min-[40rem]/rows:col-start-3" : "w-[calc(75%-6.7px)] @min-[40rem]/rows:col-start-4 @min-[40rem]/rows:w-full"
          }`}
        >
          <Choice small fit label={`Avdrag, ${name}`} options={other ? OTHER_CHOICES : RUT_CHOICES} value={choice} onChange={setChoice} />
        </div>
      )}
    </div>
  );
}

// The Prislista to read: the tabs as chips (with how many rows), the chosen tab as a table (Typ, Pris,
// Invändigt as "+40 kr": added to the price, RUT), and the pencil (Ändra). The handle under it shows every tab at once (tap, click the arrow, or pull).
function PriceView({ items, tabs, saved, onEdit }: { items: Item[]; tabs: SavedTab[]; saved: string; onEdit: () => void }) {
  const [shown, setShown] = useState(tabs[0]?.name ?? "");
  const { open, box, handle } = usePullOpen();
  const rowsOf = (name: string) => items.filter((i) => i.section === name);
  // The deduction as a small tag: its share, Utan, or Rabatt (an Övrigt row taken off before RUT).
  const rut = (i: Item) =>
    i.discount ? (
      <span className="rounded-md px-2 py-0.5 text-xs font-semibold text-fg-subtle ring-1 ring-edge">Rabatt</span>
    ) : i.rut ? (
      // The share alone, on one line (no RUT or ROT name in the dashboard, a new rate is one number).
      <span className="rounded-md bg-raised px-2 py-0.5 text-xs font-semibold whitespace-nowrap">{percentOf(i.rut_percent)} %</span>
    ) : (
      <span className="rounded-md px-2 py-0.5 text-xs font-semibold text-fg-subtle ring-1 ring-edge">Utan</span>
    );
  const table = (name: string) => {
    const other = name === OTHER;
    const rows = rowsOf(name);
    if (!rows.length) return <p className="py-2 text-sm text-fg-subtle">Inga rader än.</p>;
    return (
      // table-fixed and the same column widths in every tab: with "Visa alla flikar" the tables sit under each
      // other, and Pris, Invändigt and RUT line up across them (an auto table sizes its columns by its own names).
      <table className="w-full table-fixed border-collapse">
        <colgroup>
          <col />
          {!other && <col className="w-[4.75rem]" />}
          {!other && <col className="w-[5.25rem]" />}
          <col className="w-16" />
        </colgroup>
        <thead>
          <tr className="text-xs text-fg-subtle">
            <th className="pb-1.5 text-left font-medium">Typ</th>
            {!other && <th className="pb-1.5 text-right font-medium whitespace-nowrap">Pris</th>}
            {!other && <th className="pb-1.5 pl-3 text-right font-medium whitespace-nowrap">Invändigt</th>}
            <th className="pb-1.5 text-right font-medium whitespace-nowrap">Avdrag</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((i) => (
            <tr key={i.id} className={`border-t border-edge ${i.active ? "" : "text-fg-subtle"}`}>
              <td className="py-2.5 pr-3 break-words">
                {i.name}
                {!i.active && <span className="ml-1.5 text-xs">(dold)</span>}
              </td>
              {!other && <td className="py-2.5 text-right font-num whitespace-nowrap tabular-nums">{i.price_out ? `${i.price_out} kr` : ""}</td>}
              {!other && (
                <td className="py-2.5 pl-3 text-right font-num whitespace-nowrap text-fg-subtle tabular-nums">{i.price_in !== null ? `+${i.price_in} kr` : ""}</td>
              )}
              <td className="py-2.5 text-right">{rut(i)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  };
  const tableWithNote = (name: string) => (
    <>
      {table(name)}
      {name === TRAVEL && <ZoneInfo />}
    </>
  );
  return (
    <div className="flex flex-col gap-3">
      {/* How many tabs, and the pencil (Ändra) fixed in the top right corner, where the settings button sits while
          changing: one place for "change this". Then every tab as a chip (hidden while all are open). */}
      <div className="flex items-center gap-3">
        <span className="text-sm text-fg-muted">{open ? "Alla flikar" : `${tabs.length} flikar`} · före avdrag</span>
        <button
          type="button"
          onClick={onEdit}
          aria-label="Ändra prislistan"
          title="Ändra prislistan"
          className="press ml-auto flex size-11 shrink-0 items-center justify-center rounded-xl border border-edge-strong hover:bg-fg/5"
        >
          <FilePenLine size={19} strokeWidth={1.8} aria-hidden />
        </button>
      </div>
      {!open && (
        <FilterChips
          wrap
          label="Flikar"
          value={shown}
          chips={tabs.map((t) => ({ value: t.name, label: t.name, count: rowsOf(t.name).length }))}
          onPick={setShown}
        />
      )}
      <div ref={box} className="flex flex-col gap-5 overflow-hidden">
        {open
          ? tabs.map((t) => (
              <section key={t.name} aria-label={t.name} className="flex flex-col gap-1">
                <h3 className="font-semibold">{t.name}</h3>
                {tableWithNote(t.name)}
              </section>
            ))
          : tableWithNote(shown)}
      </div>
      <PullHandle open={open} label="Alla flikar" text={open ? "Visa en flik" : "Visa alla flikar"} handle={handle} />
      {saved && (
        <p aria-live="polite" className="text-success">
          {saved}
        </p>
      )}
    </div>
  );
}

// Under Resa: which places each zone holds (lib/travel.ts decides, this only reads it). Closed until the i is tapped.
function ZoneInfo() {
  return (
    <details className="group text-sm">
      <summary className="press inline-flex h-9 cursor-pointer list-none items-center gap-1.5 rounded-full px-2 text-fg-muted hover:bg-fg/5 hover:text-fg [&::-webkit-details-marker]:hidden">
        <Info size={16} aria-hidden /> Vilka orter hör till zonerna?
      </summary>
      <dl className="mt-1 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 rounded-xl bg-raised px-3 py-2.5">
        {ZONE_PLACES.map((z) => (
          <Fragment key={z.zone}>
            <dt className="font-semibold whitespace-nowrap">{z.zone}</dt>
            <dd className="text-fg-muted">{z.places}</dd>
          </Fragment>
        ))}
      </dl>
    </details>
  );
}
