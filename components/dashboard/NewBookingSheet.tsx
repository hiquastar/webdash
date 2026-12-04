"use client";
// @map Ny bokning as a panel, the same frame as the job details: slides up on phones, in from the right on PC.

import { useEffect, useRef } from "react";
import { useSheet } from "@/components/dashboard/useSheet";
import SheetFrame, { CloseButton } from "@/components/dashboard/SheetFrame";
import AddBookingForm from "@/components/dashboard/AddBookingForm";
import type { BookingCustomer, Preset } from "@/components/dashboard/NewBookingProvider";
import type { KnownStreet } from "@/lib/places";
import type { PriceItem } from "@/lib/pricing";

type Props = {
  customers: BookingCustomer[] | null; // null: failed to load
  streets: KnownStreet[];
  services: { id: number; name: string; price_sek: number }[];
  priceItems: PriceItem[];
  preset?: Preset; // a customer or a day chosen before the panel opened
  onClose: () => void;
};

export default function NewBookingSheet({ customers, streets, services, priceItems, preset, onClose }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null);

  // Something typed or tapped in the form: closing by mistake (a swipe, Esc, the backdrop) asks first,
  // or everything typed would be gone. Set in event handlers, read when closing.
  const touched = useRef(false);
  // Slides in and out, can be dragged down (phone) or right (PC) to close, and Esc closes it.
  // dismiss closes with the slide out, onClose would just make it vanish. close: after a save, no question.
  const { sheet, backdrop, dismiss, close } = useSheet(
    onClose,
    () => !touched.current || window.confirm("Stäng utan att spara? Det du har fyllt i försvinner."),
  );

  // The keyboard starts on the close button.
  useEffect(() => closeRef.current?.focus(), []);

  return (
    <SheetFrame labelledBy="new-title" sheet={sheet} backdrop={backdrop} onDismiss={dismiss} width="md:w-[480px]">
        <header className="flex items-center justify-between gap-3">
          <h2 id="new-title" className="text-2xl font-extrabold tracking-tight">Ny bokning</h2>
          <CloseButton ref={closeRef} onClick={dismiss} />
        </header>
        <div
          onInput={() => {
            touched.current = true;
          }}
          onClick={() => {
            touched.current = true;
          }}
        >
          <AddBookingForm customers={customers} streets={streets} services={services} priceItems={priceItems} preset={preset} onSaved={close} />
        </div>
    </SheetFrame>
  );
}
