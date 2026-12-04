"use client";
// @map The form on Inställningar > Företagsuppgifter: the phone, e-mail, address, org.nr and Google link that the
// public site shows (footer, Kontakt, Om oss, Frågor, Integritetspolicy, Google's company card). Saved by
// saveCompanySettings (actions.ts next to it), which checks every field again.

import { useActionState, useTransition } from "react";
import { saveCompanySettings } from "@/app/dashboard/installningar/actions";
import type { FormState } from "@/app/dashboard/actions";
import type { CompanyInfo } from "@/lib/company";

const field = "h-11 w-full min-w-0 rounded-xl border border-edge-strong bg-canvas px-3 text-base";
const label = "flex min-w-0 flex-col gap-1.5 text-sm font-semibold";

export default function CompanySettings({ initial }: { initial: CompanyInfo }) {
  const [state, formAction, pending] = useActionState(saveCompanySettings, { ok: false, message: "" } as FormState);
  const [, startTransition] = useTransition();
  return (
    <form
      className="flex flex-col gap-4"
      // Sent by hand so a refused save keeps what was typed.
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => formAction(data));
      }}
    >
      <label className={label}>
        Telefon
        <input name="phone" type="tel" inputMode="tel" autoComplete="off" defaultValue={initial.phone} required className={field} />
        <span className="font-normal text-fg-muted">Skrivs som du vill att det syns, t.ex. 070-174 06 00.</span>
      </label>
      <label className={label}>
        E-post
        <input name="email" type="email" autoComplete="off" defaultValue={initial.email} required className={field} />
        <span className="font-normal text-fg-muted">Syns på hemsidan, och kontaktformuläret skickas hit.</span>
      </label>
      <label className={label}>
        Gatuadress
        <input name="street" autoComplete="off" defaultValue={initial.street} required className={field} />
      </label>
      <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3">
        <label className={label}>
          Postnummer
          <input name="postcode" inputMode="numeric" autoComplete="off" defaultValue={initial.postcodeShown} required maxLength={6} className={field} />
        </label>
        <label className={label}>
          Ort
          <input name="city" autoComplete="off" defaultValue={initial.city} required className={field} />
        </label>
      </div>
      <label className={label}>
        Org.nr
        <input name="orgNr" autoComplete="off" defaultValue={initial.orgNr} required maxLength={11} className={field} />
      </label>
      <label className={label}>
        Google-länk
        <input name="google" type="url" autoComplete="off" defaultValue={initial.google} required className={field} />
        <span className="font-normal text-fg-muted">Länken till företagets omdömen på Google.</span>
      </label>
      <label className={label}>
        Facebook
        <input name="facebook" type="url" autoComplete="off" defaultValue={initial.facebook} placeholder="https://www.facebook.com/..." className={field} />
      </label>
      <label className={label}>
        Instagram
        <input name="instagram" type="url" autoComplete="off" defaultValue={initial.instagram} placeholder="https://www.instagram.com/..." className={field} />
      </label>
      <label className={label}>
        TikTok
        <input name="tiktok" type="url" autoComplete="off" defaultValue={initial.tiktok} placeholder="https://www.tiktok.com/@..." className={field} />
        <span className="font-normal text-fg-muted">Tomt: ikonen syns i sidfoten men leder ingenstans.</span>
      </label>
      <div className="flex items-center gap-3">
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
