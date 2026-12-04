"use client";
// @map The service as big buttons (Utvändig, Invändig, Abonnemang), one tap instead of a list.
// Used in Ny bokning (AddBookingForm) and when a booked job is changed (JobSheet). Sends service_id.

import { kr } from "@/lib/pricing";

type Service = { id: number; name: string; price_sek: number };

export default function ServicePicker({
  services,
  value,
  onChange,
  className = "",
}: {
  services: Service[];
  value: number | null;
  onChange: (id: number) => void;
  className?: string;
}) {
  // One service (Fönsterputs): nothing to choose, so only the hidden field is sent.
  if (services.length === 1) return <input type="hidden" name="service_id" value={services[0].id} />;
  return (
    <div role="radiogroup" aria-label="Tjänst" className={`flex flex-col gap-1.5 ${className}`}>
      <span className="text-sm font-semibold text-fg-muted">Tjänst</span>
      <input type="hidden" name="service_id" value={value ?? ""} />
      <div className="grid grid-cols-3 gap-2">
        {services.map((s) => {
          const on = s.id === value;
          return (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(s.id)}
              className={`flex min-h-[60px] flex-col items-center justify-center gap-0.5 rounded-xl border px-1 text-center ${
                on ? "border-accent bg-accent text-on-accent" : "border-edge-strong bg-canvas"
              }`}
            >
              <strong className="leading-tight">{s.name.replace(/ puts$/i, "")}</strong>
              <span className="text-sm">{kr.format(s.price_sek)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
