// @map Jobs per month for the whole year. Each bar is a link that jumps to that month.

import Link from "next/link";

type Bar = { label: string; count: number; href: string; current: boolean; future: boolean; name: string };

export default function YearBars({ year, bars }: { year: number; bars: Bar[] }) {
  const max = Math.max(...bars.map((b) => b.count), 1);
  return (
    <section aria-label={`Jobb per månad ${year}`} className="flex flex-col gap-2.5 rounded-2xl border border-edge bg-surface px-4 py-3.5">
      <h2 className="text-sm font-bold text-fg-muted">Jobb per månad {year}</h2>
      <div className="grid grid-cols-12 items-end gap-1">
        {bars.map((b) => (
          <Link
            key={b.label}
            href={b.href}
            scroll={false}
            aria-label={`${b.name}, ${b.count} jobb`}
            aria-current={b.current ? "date" : undefined}
            className="flex h-16 flex-col items-center justify-end gap-1.5"
          >
            <span
              className={`w-full max-w-[18px] rounded ${b.current ? "bg-accent" : b.future ? "bg-edge-strong" : "bg-fg-subtle"}`}
              style={{ height: `${Math.max(4, Math.round((b.count / max) * 36))}px` }}
            />
            <span className={`text-[11px] ${b.current ? "font-extrabold text-fg" : "text-fg-subtle"}`}>{b.label}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
