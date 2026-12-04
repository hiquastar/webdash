// @map Numbers for the overview: revenue per month and this month's running total.
// Pure functions: rows in, numbers out. Easy to test, no database here.

import { income, keyOf, type Booking } from "@/lib/jobs";

// --- 1. Revenue per month ---
// Finished jobs only, the last 12 months including this one. Oldest first.
// rows: the sums per Swedish month (revenuePerMonth in lib/db/bookings.ts), like { month: "2026-10", total: 8450 }.
export function revenueByMonth(
  rows: { month: string; total: number }[],
  today: string,
  months = 12,
) {
  const [y, m] = today.split("-").map(Number);
  const totals = new Map(rows.map((r) => [r.month, Number(r.total)]));
  return Array.from({ length: months }, (_, i) => {
    const key = new Date(Date.UTC(y, m - months + i, 1))
      .toISOString()
      .slice(0, 7);
    return {
      key,
      month: Number(key.slice(5)) - 1,
      total: totals.get(key) ?? 0,
    };
  });
}

// Running total of this month, day by day up to today. Always going up: the glowing line with the star.
export function monthCumulative(bookings: Booking[], today: string) {
  const month = today.slice(0, 7);
  const days = Number(today.slice(8));
  let total = 0;
  return Array.from({ length: days }, (_, i) => {
    const key = `${month}-${String(i + 1).padStart(2, "0")}`;
    for (const b of bookings)
      if (b.status === "done" && keyOf(b.starts_at) === key)
        total += income(b);
    return total;
  });
}
