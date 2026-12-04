"use client";
// @map Form to add a new booking. Top to bottom: Abonnemang or Engång, the customer (a card, or Ny kund),
// the abonnemang's terms, the windows, a summary to agree on with the customer (price, terms, and the visits
// with their times: Prognos), then day, time, note and Boka. An abonnemang books its first visit and the next ones.

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { ChevronDown } from "lucide-react";
import { createBooking, findStreets, postcodeInfo, subscriptionWindows, type FormState } from "@/app/dashboard/actions";
import DateStrip from "@/components/dashboard/booking/DateStrip";
import TimeWheel from "@/components/dashboard/booking/TimeWheel";
import WindowPicker from "@/components/dashboard/booking/WindowPicker";
import ServicePicker from "@/components/dashboard/booking/ServicePicker";
import Choice from "@/components/dashboard/booking/Choice";
import TermsPicker, { startTerms, type Terms } from "@/components/dashboard/booking/TermsPicker";
import PriceLines from "@/components/dashboard/booking/PriceLines";
import Prognos from "@/components/dashboard/booking/Prognos";
import { useVisits } from "@/components/dashboard/booking/useVisits";
import { MIN_PER_WINDOW, NOTHING, feeFor, pickedOf, quote, samePicked, windowCount, type Picked, type PriceItem } from "@/lib/pricing";
import { travelZone } from "@/lib/travel";
import { KIND } from "@/lib/status";
import { visitsPerYear } from "@/lib/customers";
import { useClash } from "@/components/dashboard/booking/useClash";
import { firstSlot, pad, toIso } from "@/lib/when";
import { todayKey } from "@/lib/jobs";
import { usePlans, type BookingCustomer, type Preset } from "@/components/dashboard/NewBookingProvider";
import { RULES, type CustomerField } from "@/lib/customerRules";
import { fold, streetOf } from "@/lib/fold";
import type { KnownStreet } from "@/lib/places";

type Props = {
  customers: BookingCustomer[] | null; // null: failed to load
  streets: KnownStreet[]; // streets earlier customers live on, with their postcode and ort
  services: { id: number; name: string; price_sek: number }[];
  priceItems: PriceItem[]; // the window price list; empty: no window picker
  onSaved: () => void; // the panel closes itself with this (the form goes with it)
  preset?: Preset; // start with this customer and/or this day
};

const initialState: FormState = { ok: false, message: "" };
const field = "h-12 w-full min-w-0 rounded-xl border border-edge-strong bg-canvas px-3 text-base font-normal";
const label = "flex flex-col gap-1.5 text-sm font-semibold text-fg-muted";
// One line in the street list: "Södra Tvärgatan, 263 31 Höganäs" (or without the postcode when it is unknown).
const optionText = (s: KnownStreet) =>
  [s.name, [s.postal_code.replace(/^(\d{3})(\d{2})$/, "$1 $2"), s.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");
// Swedish time, so a phone set to another time zone still shows the hour the job really starts.
const whenText = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

export default function AddBookingForm({ customers, streets, services, priceItems, onSaved, preset }: Props) {
  // Today in Swedish time, worked out on the phone when the panel opens: a page left open overnight
  // would otherwise still start the date strip on yesterday. (The panel only opens after a tap, so no server render.)
  const [today] = useState(() => todayKey());
  // A preset day starts at 09:00, otherwise the first free working slot.
  const startSlot = () => (preset?.day ? { day: preset.day, hour: 9, minute: 0 } : firstSlot(today));
  const [state, formAction, pending] = useActionState(createBooking, initialState);
  // A request from the site (Bekräfta): a known customer, or a new one filled in from it.
  const req = preset?.request;
  const [isNewCustomer, setIsNewCustomer] = useState(!!req && !req.customerId);
  // Abonnemang (its first visit and the next ones) or Engång (one job).
  const [kind, setKind] = useState<keyof typeof KIND>(req?.plan ? "abonnemang" : "engang");
  const isAbo = kind === "abonnemang";
  const plans = usePlans();
  const [terms, setTerms] = useState<Terms>(() => {
    const wished = plans.find((p) => p.name === req?.plan);
    return wished ? { plan: wished.name, weeks: wished.weeks, season: "Helår" } : startTerms(plans);
  });
  // The chosen customer, shown as a card (name, kundnummer, address) so staff see it is the right one.
  const [customerId, setCustomerId] = useState(preset?.customerId ?? req?.customerId ?? "");
  const chosen = customers?.find((c) => c.id === customerId);
  // With one service (Fönsterputs) it is chosen from the start and the choice is not shown.
  const onlyService = services.length === 1 ? services[0].id : null;
  const [serviceId, setServiceId] = useState<number | null>(onlyService);
  const [slot, setSlot] = useState(startSlot);
  // The windows. A customer with an abonnemang fills them in from it (asked when the customer is chosen).
  // The Resa zone starts as the one of where the customer lives (worked out on the server).
  const travelOf = (id: string) => customers?.find((c) => c.id === id)?.travel ?? null;
  const [picked, setPicked] = useState<Picked>(() => req?.picked ?? { ...NOTHING, travel: travelOf(preset?.customerId ?? "") });
  const q = quote(priceItems, picked);
  const hasWindows = q.hasWindows;
  // How long one visit takes: 5 minutes a window.
  const windows = windowCount(q.lines);
  const minutes = windows * MIN_PER_WINDOW;
  // pickerKey: a new key draws the picker again, so the parts with windows open after a fill.
  const [pickerKey, setPickerKey] = useState(0);
  // The customer whose abonnemang windows were asked for last. A slow answer for anyone else is ignored
  // (a customer picked by hand while the "Boka igen" fill was still on its way). Read only in callbacks.
  const asked = useRef("");
  // The abonnemang's agreed price per visit and its windows: an Engång job with exactly these windows is saved
  // at the agreed price (the server's rule), so the summary must show that price, not today's Prislista.
  const [agreed, setAgreed] = useState<{ customerId: string; picked: Picked; price: number } | null>(null);
  const fillFrom = (customerId: string) => {
    asked.current = customerId;
    if (!customerId || !priceItems.length) return;
    subscriptionWindows(customerId)
      .then((w) => {
        if (!w || asked.current !== customerId) return;
        setPicked(w.picked);
        setAgreed({ customerId, ...w });
        setPickerKey((k) => k + 1);
      })
      .catch(() => {}); // no fill: the windows can still be picked by hand
  };
  // Boka igen from a customer: fill once when the panel opens. Closing it forgets the question.
  useEffect(() => {
    if (preset?.customerId) fillFrom(preset.customerId);
    return () => {
      asked.current = "";
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the panel opens
  }, []);

  const form = useRef<HTMLFormElement>(null);
  const [, startTransition] = useTransition();
  // Where the typed postcode is: "Råå · Helsingborg kommun · Skåne län", or a hint if it is unknown.
  const [where, setWhere] = useState("");
  // All Swedish orter, for the suggestions under the Ort field. Loaded only when Ny kund opens (about 20 kB).
  const [orter, setOrter] = useState<string[]>([]);
  useEffect(() => {
    if (!isNewCustomer || orter.length) return;
    let alive = true;
    import("@/lib/data/orter.json").then((m) => alive && setOrter(m.default));
    return () => {
      alive = false;
    };
  }, [isNewCustomer, orter.length]);

  // Problems with the new customer's details, shown under each field.
  const [errors, setErrors] = useState<Partial<Record<CustomerField, string>>>({});
  const check = (key: CustomerField, value: string) =>
    setErrors((e) => ({ ...e, [key]: RULES[key](value) ?? undefined }));

  // One field of the new customer. Checked when you leave it, and again while you fix it.
  const customerField = (key: CustomerField, text: string, input: React.InputHTMLAttributes<HTMLInputElement>) => (
    <label className={label}>
      {text}
      <input
        name={key}
        aria-invalid={!!errors[key]}
        aria-describedby={errors[key] ? `${key}-err` : undefined}
        className={`${field} ${errors[key] ? "border-warn" : ""}`}
        defaultValue={req?.fields[key]}
        {...input}
        // The field's own work first (it may tidy the value), then the check.
        onBlur={(e) => {
          input.onBlur?.(e);
          check(key, e.currentTarget.value);
        }}
        onChange={(e) => {
          if (errors[key]) check(key, e.currentTarget.value);
          input.onChange?.(e);
        }}
      />
      {errors[key] && (
        <span id={`${key}-err`} className="text-sm font-normal text-warn">
          {errors[key]}
        </span>
      )}
    </label>
  );

  // Asks the server where a postcode is, shows it under the fields and fills the ort
  // (unless the user typed their own). Used when the postcode is typed and when a known street fills it.
  const findPlace = (input: HTMLInputElement) => {
    const digits = input.value.replace(/\s/g, "");
    const city = input.form?.elements.namedItem("city");
    if (digits.length !== 5) {
      setWhere("");
      return;
    }
    // Remember what we asked, so a slow answer for an older postcode is ignored.
    input.dataset.asked = digits;
    // The old place goes at once: it must not stand under a new postcode while (or if) no answer comes.
    setWhere("");
    postcodeInfo(digits)
      .then((p) => {
        if (input.dataset.asked !== digits) return;
        if (!p) {
          setWhere("Okänt postnummer. Kolla siffrorna, eller skriv orten själv.");
          return;
        }
        setWhere(`${p.ort} · ${p.kommun} kommun · ${p.lan}`);
        // A new customer: choose the Resa zone of the postcode (outside Skåne the farthest; it can still be changed). Only for a postcode
        // not answered before: picking a street with the same postcode must not tick it again after an untick.
        if (input.dataset.answered !== digits) setPicked((old) => ({ ...old, travel: feeFor(priceItems, travelZone(p) ?? 3) }));
        input.dataset.answered = digits;
        if (city instanceof HTMLInputElement && city.dataset.typed !== "1") {
          city.value = p.ort;
          if (errors.city) check("city", p.ort);
        }
      })
      .catch(() => {
        if (input.dataset.asked === digits) setWhere("Kunde inte kolla postnumret. Kolla nätet, eller skriv orten själv.");
      });
  };

  // Street suggestions under Adress. typedStreet is what was typed without the house number.
  // found comes from the street list on the server (OSM, Skåne and around); earlier customers' streets come first.
  const [typedStreet, setTypedStreet] = useState("");
  const [found, setFound] = useState<KnownStreet[]>([]);
  const key = fold(typedStreet);
  const starts = (name: string) => fold(name).startsWith(key) || fold(name).includes(` ${key}`);
  const options = [
    ...new Map(
      [...(key.length < 2 ? [] : streets.filter((s) => starts(s.name))), ...found].map((s) => [optionText(s), s]),
    ).values(),
  ].slice(0, 12);

  // Fills postcode and ort from a street (only empty fields, unless the user picked the street from the list).
  const fillPlace = (form: HTMLFormElement | null, postalCode: string, ort: string, force: boolean) => {
    const code = form?.elements.namedItem("postal_code");
    const city = form?.elements.namedItem("city");
    if (city instanceof HTMLInputElement && ort && (force || !city.value.trim())) city.value = ort;
    if (code instanceof HTMLInputElement && postalCode && (force || !code.value.trim())) {
      code.value = postalCode.replace(/^(\d{3})(\d{2})$/, "$1 $2");
      findPlace(code); // shows "Ort · kommun · län" to check
    }
    setErrors((e) => ({ ...e, postal_code: undefined, city: undefined }));
  };

  // Our own list under Adress, not a <datalist>: the browser filters a datalist letter by letter,
  // so "sodra" would hide "Södra Tvärgatan" even though the server found it. active = the row the arrow keys are on.
  const [listOpen, setListOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const showList = listOpen && options.length > 0;

  // Picking a street: Adress becomes "Södra Tvärgatan " (the house number comes next), postcode and ort fill in.
  // the form comes from the element that was used (Adress or the row), so no ref is read while drawing
  const pickStreet = (s: KnownStreet, from: HTMLFormElement | null) => {
    const input = from?.elements.namedItem("address");
    if (!(input instanceof HTMLInputElement)) return;
    input.value = `${s.name} `;
    setTypedStreet(s.name);
    fillPlace(from, s.postal_code, s.city, true);
    setListOpen(false);
    setActive(-1);
    input.focus();
  };

  // Arrow keys move through the list, Enter picks (and does not send the form), Escape closes it.
  const onAddressKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showList) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (i + step + options.length) % options.length);
    } else if (e.key === "Enter" && active >= 0) {
      e.preventDefault();
      pickStreet(options[active], e.currentTarget.form);
    } else if (e.key === "Escape") {
      e.preventDefault(); // tells the panel this Esc was used here, so it stays open
      setListOpen(false);
    }
  };

  // Typing in Adress: ask the server for streets that match (after a short pause).
  const onAddress = (input: HTMLInputElement) => {
    setListOpen(true);
    setActive(-1);
    const street = input.value.trim() ? streetOf(input.value) : "";
    if (street === typedStreet) return; // only the house number changed
    setTypedStreet(street);
    // Wait until typing pauses for 200 ms, then ask once (not once per key). The timer lives on the input.
    window.clearTimeout(Number(input.dataset.timer));
    if (fold(street).length < 2) return setFound([]);
    // Remember what we asked, so a slow answer for older text is ignored.
    input.dataset.asked = street;
    input.dataset.timer = String(
      window.setTimeout(() => findStreets(street).then((r) => input.dataset.asked === street && setFound(r)), 200),
    );
  };

  // Leaving Adress without picking: "sodra tvargatan 3" gets the known spelling ("Södra Tvärgatan 3").
  // Postcode and ort are filled only when every match agrees on them, so a street in two towns is never guessed.
  const tidyAddress = (input: HTMLInputElement) => {
    setListOpen(false);
    const typed = input.value.trim();
    const street = typed ? streetOf(typed) : "";
    const same = options.filter((s) => fold(s.name) === fold(street));
    if (!same.length) return;
    input.value = same[0].name + typed.slice(street.length);
    const one = (xs: string[]) => (new Set(xs).size === 1 ? xs[0] : "");
    const ort = one(same.map((s) => s.city));
    fillPlace(input.form, ort ? one(same.map((s) => s.postal_code).filter(Boolean)) : "", ort, false);
  };

  // Only a save that went well closes the panel (and the form with it).
  // A mistake keeps everything you typed, and the message shows under the button.
  useEffect(() => {
    if (state.ok) onSaved();
  }, [state, onSaved]);

  // The server gets one exact moment, made from the day and the time the user picked.
  const startsAt = toIso(slot.day, slot.hour, slot.minute);
  const { clash, checking } = useClash(startsAt);
  const coming = useVisits(startsAt, terms.weeks, terms.season, isAbo && hasWindows);
  const service = services.find((x) => x.id === serviceId)?.name ?? "Fönsterputs";
  // An Engång job for this customer with exactly the abonnemang's windows: the agreed price (null: Prislista).
  const agreedPrice =
    !isAbo && !isNewCustomer && agreed?.customerId === customerId && q.windows && samePicked(pickedOf(q.windows), agreed.picked)
      ? agreed.price
      : null;

  return (
    <form
      ref={form}
      // noValidate: our own messages under the fields instead of the browser's small bubbles.
      noValidate
      // Sent by hand, not with action={...}: React would empty the form after EVERY send,
      // also when the server said no (for example a wrong postcode).
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        // New customer: check every field first. Problems show under the fields, nothing is sent.
        if (isNewCustomer) {
          const found: Partial<Record<CustomerField, string>> = {};
          for (const key of Object.keys(RULES) as CustomerField[]) {
            const problem = RULES[key](String(data.get(key) ?? ""));
            if (problem) found[key] = problem;
          }
          setErrors(found);
          const first = Object.keys(found)[0];
          if (first) {
            e.currentTarget.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
            return;
          }
        }
        startTransition(() => formAction(data));
      }}
      className="grid grid-cols-1 gap-5 sm:grid-cols-2"
    >
      {/* What kind of job. Abonnemang sends its terms (TermsPicker) and books the next visits too. */}
      <div className="sm:col-span-2">
        <input type="hidden" name="kind" value={kind} />
        {req && <input type="hidden" name="request_id" value={req.id} />}
        <Choice
          label="Vilket slags jobb"
          options={[
            { value: "abonnemang", text: KIND.abonnemang.label },
            { value: "engang", text: KIND.engang.label },
          ]}
          value={kind}
          onChange={setKind}
        />
      </div>

      {/* Customer: one that exists (a card), or a new one */}
      <div className="flex flex-col gap-2 sm:col-span-2">
        <span className="text-sm font-semibold text-fg-muted">Kund</span>
        <Choice
          small
          label="Kund"
          options={[
            { value: "old", text: "Befintlig" },
            { value: "new", text: "Ny kund" },
          ]}
          value={isNewCustomer ? "new" : "old"}
          onChange={(v) => {
            setIsNewCustomer(v === "new");
            // A new customer starts empty: the windows and travel fee of a customer picked before must not
            // price this booking (a late answer for that customer is ignored). Back to Befintlig (after a mis-tap):
            // the chosen customer is set up again, as when picked in the list, so their price is not lost.
            const id = v === "new" ? "" : customerId;
            setAgreed(null);
            setPicked({ ...NOTHING, travel: travelOf(id) });
            setPickerKey((k) => k + 1);
            fillFrom(id);
          }}
        />
        {isNewCustomer ? (
          <>
            <input type="hidden" name="customer_id" value="new" />
            {/* min-w-0: a fieldset is never narrower than its content by default, that pushed the panel wider than the screen */}
            <fieldset className="flex min-w-0 flex-col gap-3 rounded-xl bg-raised p-4">
              <legend className="sr-only">Ny kund</legend>
              {/* First: needed for RUT-avdrag. Saved as 12 digits, the kundnummer is made by the database. */}
              {customerField("personnummer", "Personnummer", {
                type: "text",
                required: true,
                inputMode: "numeric",
                autoComplete: "off",
                placeholder: "ÅÅÅÅMMDD-XXXX",
              })}
              {/* Always side by side, also on a phone: two short fields. */}
              <div className="grid grid-cols-2 gap-3">
                {customerField("first_name", "Förnamn", { type: "text", required: true, autoComplete: "given-name" })}
                {customerField("last_name", "Efternamn", { type: "text", required: true, autoComplete: "family-name" })}
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {customerField("phone", "Telefon", { type: "tel", required: true, autoComplete: "tel", placeholder: "070 123 45 67" })}
                {customerField("email", "E-post", { type: "email", required: true, autoComplete: "email", placeholder: "namn@exempel.se" })}
              </div>
              {customerField("address", "Adress", {
                type: "text",
                required: true,
                // off: the browser's own address memory would cover our list (and it holds the staff's address, not the customer's)
                autoComplete: "off",
                placeholder: "Storgatan 3",
                role: "combobox",
                "aria-autocomplete": "list",
                "aria-expanded": showList,
                "aria-controls": "streets-list",
                "aria-activedescendant": showList && active >= 0 ? `street-${active}` : undefined,
                onChange: (e) => onAddress(e.currentTarget),
                onKeyDown: onAddressKey,
                onBlur: (e) => tidyAddress(e.currentTarget),
              })}
              {/* Matching streets with where they are. In the flow (not floating), so a phone keyboard never covers it. */}
              {showList && (
                <ul id="streets-list" role="listbox" aria-label="Gator" className="-mt-1 flex flex-col overflow-hidden rounded-xl border border-edge bg-surface">
                  {options.map((s, i) => (
                    <li
                      key={optionText(s)}
                      id={`street-${i}`}
                      role="option"
                      aria-selected={i === active}
                      // mousedown would move focus away from Adress (and close the list) before the click lands
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={(e) => pickStreet(s, e.currentTarget.closest("form"))}
                      className={`flex cursor-pointer items-baseline justify-between gap-3 px-3 py-2.5 hover:bg-raised ${i === active ? "bg-raised" : ""}`}
                    >
                      <span className="truncate text-fg">{s.name}</span>
                      <span className="shrink-0 text-sm text-fg-muted">
                        {[s.postal_code.replace(/^(\d{3})(\d{2})$/, "$1 $2"), s.city].filter(Boolean).join(" ")}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {/* The ort fills itself from the postcode (all of Sweden, checked on the server) until you type your own. */}
              <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-start gap-3">
                {customerField("postal_code", "Postnummer", {
                  type: "text",
                  required: true,
                  inputMode: "numeric",
                  autoComplete: "postal-code",
                  placeholder: "123 45",
                  onChange: (e) => findPlace(e.currentTarget),
                })}
                {customerField("city", "Ort", {
                  type: "text",
                  required: true,
                  autoComplete: "address-level2",
                  placeholder: "Helsingborg",
                  list: "orter-list",
                  onInput: (e) => (e.currentTarget.dataset.typed = "1"),
                })}
              </div>
              {where && <p className="-mt-1 text-sm text-fg-muted">{where}</p>}
              {/* The browser shows matching orter while you type (Rå... -> Råå). */}
              <datalist id="orter-list">
                {orter.map((o) => (
                  <option key={o} value={o} />
                ))}
              </datalist>
            </fieldset>
          </>
        ) : (
          // The card shows who is chosen; the phone's own list lies invisible on top of it, so a tap opens it.
          <div className="relative flex items-center justify-between gap-3 rounded-xl border border-edge-strong bg-canvas px-3.5 py-3 has-[select:focus-visible]:outline-2 has-[select:focus-visible]:outline-accent">
            <span className="flex min-w-0 flex-col gap-0.5">
              {chosen ? (
                <>
                  <span className="flex min-w-0 items-baseline gap-3">
                    <b className="truncate text-base font-semibold text-fg">{chosen.name}</b>
                    {chosen.customer_no && (
                      <span className="shrink-0 font-num text-sm text-fg-subtle tabular-nums">
                        <span aria-hidden className="mr-1.5">
                          •
                        </span>
                        {chosen.customer_no}
                      </span>
                    )}
                  </span>
                  {chosen.place && <span className="truncate text-sm text-fg-muted">{chosen.place}</span>}
                </>
              ) : (
                <span className="text-fg-muted">Välj kund</span>
              )}
            </span>
            <span aria-hidden className="flex shrink-0 items-center gap-0.5 text-sm font-semibold text-accent">
              {chosen ? "Byt" : "Välj"}
              <ChevronDown size={16} />
            </span>
            <select
              name="customer_id"
              required
              aria-label="Kund"
              value={customerId}
              // Remember who was asked about, so a slow answer for an earlier pick is ignored.
              onChange={(e) => {
                const select = e.currentTarget;
                const id = select.value;
                setCustomerId(id);
                // A new customer starts empty: the windows of the one picked before must not stay
                // (they would price this booking). Their abonnemang, if any, fills in below.
                setPicked({ ...NOTHING, travel: travelOf(id) });
                setPickerKey((k) => k + 1);
                setAgreed(null);
                fillFrom(id);
              }}
              className="absolute inset-0 size-full cursor-pointer opacity-0"
            >
              <option value="" disabled>
                Välj kund
              </option>
              {(customers ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.customer_no ? `${c.customer_no} · ${c.name}` : c.name}
                </option>
              ))}
            </select>
          </div>
        )}
        {/* The list failed to load: say so, so an empty list is not mistaken for "no customers". */}
        {!isNewCustomer && customers === null && (
          <span role="alert" className="text-warn">
            Kunde inte ladda kunderna. Ladda om sidan.
          </span>
        )}
      </div>

      {/* The abonnemang's terms */}
      {isAbo && (
        <div className="sm:col-span-2">
          <TermsPicker value={terms} onChange={setTerms} />
        </div>
      )}

      {/* Service: one tap instead of opening a list */}
      <ServicePicker services={services} value={serviceId} onChange={setServiceId} className="sm:col-span-2" />

      {/* Windows: optional. With windows the price comes from them, without it is the service price. */}
      {priceItems.length > 0 && (
        <div className="sm:col-span-2">
          <WindowPicker key={pickerKey} items={priceItems} value={picked} onChange={setPicked} price={false} />
        </div>
      )}

      {/* The summary, to agree on with the customer before the time is picked: price line by line,
          the terms, and when the visits are (worked out again on the server when Boka is pressed). */}
      <section aria-label="Sammanfattning" className="flex flex-col gap-3 rounded-2xl border border-edge-strong bg-surface p-4 sm:col-span-2">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold tracking-[0.06em] text-fg-subtle uppercase">{service}</span>
          <span className={KIND[kind].className}>{KIND[kind].label}</span>
        </span>
        {hasWindows ? (
          <>
            <PriceLines
              lines={q.lines}
              frameless={picked.frameless}
              discount={q.discount}
              rut={picked.rut ? q.rut : null}
              total={agreedPrice ?? q.toPay}
              rabatt={q.rabatt}
              per={isAbo ? "besök" : undefined}
            />
            {agreedPrice !== null && agreedPrice !== q.toPay && (
              <p className="text-sm text-fg-muted">
                Samma fönster som kundens abonnemang: jobbet sparas till det avtalade priset, inte dagens prislista.
              </p>
            )}
            {isAbo && (
              <p className="text-sm text-fg-muted">
                {terms.plan} · var {terms.weeks}:e vecka · {terms.season} · ≈ {visitsPerYear(terms.weeks, terms.season)} besök/år
              </p>
            )}
            <Prognos
              title={isAbo ? "Prognos" : "Besök"}
              visits={[{ startsAt }, ...(isAbo ? coming.visits : [])]}
              minutes={minutes}
              windows={windows}
              note={isAbo ? coming.error : undefined}
            />
          </>
        ) : (
          <p className="text-fg-muted">Välj fönster ovan.</p>
        )}
      </section>

      {/* Day and time */}
      <div className="sm:col-span-2">
        <DateStrip today={today} value={slot.day} onChange={(day) => setSlot((s) => ({ ...s, day }))} />
      </div>
      <div className="flex flex-col gap-1.5 sm:col-span-2">
        <span className="text-sm font-semibold text-fg-muted">Tid</span>
        <TimeWheel hour={slot.hour} minute={slot.minute} onChange={(hour, minute) => setSlot((s) => ({ ...s, hour, minute }))} />
        <span className="first-letter:uppercase">
          {whenText.format(new Date(startsAt))}
          <span className="sr-only">
            , klockan {pad(slot.hour)}:{pad(slot.minute)}
          </span>
        </span>
        <input type="hidden" name="starts_at" value={startsAt} />
        {clash && (
          <p role="alert" className="rounded-xl border border-warn/40 bg-warn-soft px-4 py-3 font-semibold text-warn">
            {clash}
          </p>
        )}
      </div>

      <label className={`${label} sm:col-span-2`}>
        Anteckning
        {/* Two lines to start, easy to tap; field-sizing-content grows it as the text wraps (up to max-h, then it scrolls). */}
        <textarea
          name="notes"
          rows={2}
          maxLength={500}
          placeholder="Till exempel portkod"
          className="max-h-40 min-h-20 w-full min-w-0 resize-none rounded-xl border border-edge-strong bg-canvas px-3 py-2.5 text-base font-normal field-sizing-content"
        />
      </label>

      <div className="flex flex-col gap-2 sm:col-span-2">
        <button
          type="submit"
          // Windows are needed: the price always comes from them (the server checks too).
          disabled={pending || serviceId === null || !hasWindows || !!clash || checking}
          className="h-[52px] rounded-xl bg-accent text-base font-extrabold text-on-accent disabled:opacity-50"
        >
          {pending
            ? "Sparar..."
            : serviceId === null
              ? "Välj en tjänst"
              : !hasWindows
                ? "Välj fönster"
                : clash
                  ? "Välj en annan tid"
                  : isAbo
                    ? "Starta abonnemang"
                    : "Lägg till bokning"}
        </button>
        <p aria-live="polite" className={state.ok ? "text-success" : "text-warn"}>
          {state.message}
        </p>
      </div>
    </form>
  );
}
