"use client";
// @map Keeps the Ny bokning panel ready on every dashboard page. Any button can open it at once,
// because customers and services are already loaded by the layout.

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import NewBookingSheet from "@/components/dashboard/NewBookingSheet";
import type { KnownStreet } from "@/lib/places";
import type { Picked, PriceItem } from "@/lib/pricing";
import type { CustomerField } from "@/lib/customerRules";
import { DEFAULT_PLANS, type PlanRow } from "@/lib/customers";

type FormData = {
  customers: BookingCustomer[] | null; // null: failed to load
  streets: KnownStreet[];
  services: { id: number; name: string; price_sek: number }[];
  priceItems: PriceItem[]; // the window price list (Inställningar > Prislista), empty until it is filled in
  plans: PlanRow[]; // the abonnemang plans (Inställningar), the usual three when they cannot be read
};

// One customer in the Ny bokning list. place: the address line; travel: the Resa row of where they live (or none).
export type BookingCustomer = { id: string; name: string; customer_no?: number | null; place?: string; travel?: number | null };

// The window price list, also for the abonnemang form on Kunder (loaded once by the layout).
const PriceContext = createContext<PriceItem[]>([]);
export const usePriceItems = () => useContext(PriceContext);
// The abonnemang plans, for every plan choice: Ny bokning, Ändra abonnemang, the abonnemang form on Kunder.
const PlansContext = createContext<PlanRow[]>(DEFAULT_PLANS);
export const usePlans = () => useContext(PlansContext);
// The services (Utvändig, Invändig ...), also for changing a booked job (JobSheet).
const ServicesContext = createContext<FormData["services"]>([]);
export const useServices = () => useContext(ServicesContext);
// The Resa row for a customer (worked out on the server from where they live), chosen in the abonnemang form.
const TravelContext = createContext<(customerId: string) => number | null>(() => null);
export const useTravelFee = () => useContext(TravelContext);

// What the panel can start with: a customer already chosen (Boka igen), a day (a free time), or a booking request
// from the site (Förfrågningar > Bekräfta): its customer (found by personnummer or phone, else a new one with these
// fields), windows and wished plan. Saving it marks the request confirmed (createBooking).
export type RequestPreset = { id: string; customerId?: string; fields: Record<CustomerField, string>; picked: Picked; plan: string | null };
export type Preset = { customerId?: string; day?: string; request?: RequestPreset };

// A context is a value that every component inside the provider can reach, without passing it down by hand.
const OpenContext = createContext<(preset?: Preset) => void>(() => {});

function useNewBooking() {
  return useContext(OpenContext);
}

export default function NewBookingProvider({ children, ...data }: FormData & { children: ReactNode }) {
  // null = closed. An object (maybe empty) = open, with what to fill in first.
  const [preset, setPreset] = useState<Preset | null>(null);
  const show = useCallback((p?: Preset) => setPreset(p ?? {}), []);
  const close = useCallback(() => setPreset(null), []);
  const customers = data.customers;
  const travelFee = useCallback((id: string) => customers?.find((c) => c.id === id)?.travel ?? null, [customers]);

  return (
    <OpenContext.Provider value={show}>
      <PriceContext.Provider value={data.priceItems}>
        <PlansContext.Provider value={data.plans}>
        <TravelContext.Provider value={travelFee}>
          <ServicesContext.Provider value={data.services}>
            {children}
            {preset && <NewBookingSheet {...data} preset={preset} onClose={close} />}
          </ServicesContext.Provider>
        </TravelContext.Provider>
        </PlansContext.Provider>
      </PriceContext.Provider>
    </OpenContext.Provider>
  );
}

// A button that opens the panel. Use it wherever "Ny bokning" should be.
export function NewBookingButton({
  className,
  children,
  label,
  preset,
}: {
  className?: string;
  children: ReactNode;
  label?: string;
  preset?: Preset;
}) {
  const open = useNewBooking();
  return (
    <button type="button" onClick={() => open(preset)} aria-label={label} className={className}>
      {children}
    </button>
  );
}
