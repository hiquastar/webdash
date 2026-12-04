// @map Booking statuses: Swedish labels, colors, and which status comes next on a tap.
// className: the glowing tag (.gem in app/dashboard/theme.css), the same look as the customer tags on Kunder.
// dot: the small dot in the calendar and the filter chips.

export const STATUS = {
  confirmed: { label: "Bokad", className: "gem gem-peach", dot: "bg-[var(--dot-peach)]" },
  in_progress: { label: "Pågår", className: "gem gem-sapphire", dot: "bg-[var(--dot-sapphire)]" },
  done: { label: "Klar", className: "gem gem-lime", dot: "bg-[var(--dot-lime)]" },
  cancelled: { label: "Avbokad", className: "gem gem-slate", dot: "bg-[var(--dot-slate)]" },
} as const;

export type Status = keyof typeof STATUS;

// What kind of job: a visit of an abonnemang, or a one-time job. The small tag next to the title.
export const KIND = {
  abonnemang: { label: "Abonnemang", className: "gem gem-sm gem-jade" },
  engang: { label: "Engång", className: "gem gem-sm gem-amethyst" },
} as const;

export function isStatus(value: string): value is Status {
  return Object.hasOwn(STATUS, value);
}

// One tap = next status in turn. After Klar it starts over at Bokad.
// Avbokad is not in the loop, so a tap can never cancel a customer.
export const NEXT: Record<Status, Status> = {
  confirmed: "in_progress",
  in_progress: "done",
  done: "confirmed",
  cancelled: "confirmed",
};
