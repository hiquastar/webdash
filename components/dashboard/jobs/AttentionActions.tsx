"use client";
// @map Two buttons for a forgotten job: mark it done, or cancel it (asks first).

import { useState, useTransition } from "react";
import { Check } from "lucide-react";
import { updateBookingStatus } from "@/app/dashboard/actions";

export default function AttentionActions({ id, name }: { id: string; name: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  function set(status: "done" | "cancelled") {
    if (status === "cancelled" && !window.confirm(`Avboka jobbet hos ${name}?`)) return;
    setError("");
    startTransition(async () => {
      const result = await updateBookingStatus(id, status);
      if (!result.ok) setError(result.message);
    });
  }

  return (
    <div className="flex flex-col items-stretch gap-1 sm:items-end">
      <div className="grid grid-cols-[1fr_1.6fr] gap-2 sm:flex">
        <button
          type="button"
          disabled={pending}
          onClick={() => set("cancelled")}
          className="h-11 rounded-xl border border-edge-strong px-4 font-bold text-fg-muted disabled:opacity-50"
        >
          Avboka
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => set("done")}
          className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-success px-4 font-extrabold text-canvas disabled:opacity-50"
        >
          <Check size={16} strokeWidth={3} aria-hidden />
          {pending ? "Sparar..." : "Markera klar"}
        </button>
      </div>
      {error && (
        <span role="alert" className="text-xs text-warn">
          {error}
        </span>
      )}
    </div>
  );
}
