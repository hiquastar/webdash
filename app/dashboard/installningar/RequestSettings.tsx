"use client";
// @map The form on Inställningar > Förfrågningar: the e-mail that gets the site's booking requests, and the SMS
// sender (empty: no SMS). Saved by saveRequestSettings (actions.ts next to it), which checks both again.

import { useActionState, useTransition } from "react";
import { saveRequestSettings } from "@/app/dashboard/installningar/actions";
import type { FormState } from "@/app/dashboard/actions";
import type { RequestSettings as Values } from "@/lib/settings";

const field = "h-11 w-full min-w-0 rounded-xl border border-edge-strong bg-canvas px-3 text-base";

export default function RequestSettings({ initial }: { initial: Values }) {
  const [state, formAction, pending] = useActionState(saveRequestSettings, { ok: false, message: "" } as FormState);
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
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        E-post för förfrågningar
        <input name="request_email" type="email" defaultValue={initial.requestEmail} required className={field} />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        SMS-avsändare
        <input name="sms_sender" defaultValue={initial.smsSender} placeholder="Demo" maxLength={13} className={field} />
        <span className="font-normal text-fg-muted">Ett namn (3 till 11 bokstäver) eller ett nummer +46... Tomt: inget SMS.</span>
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
