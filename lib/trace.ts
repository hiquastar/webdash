// @map Live trace for Code Map. In dev it tells the map which file talked to which, so the line lights up.
// Only names of files and tables are sent, never customer data. Turned off in production.

const ON = process.env.NODE_ENV === "development";
const MAP_URL = "http://127.0.0.1:4321/api/trace";

type Hop = { from: string; to: string; label?: string; ms?: number };

// Fire and forget: never waits, never throws. If the map is closed, nothing happens.
export function trace(hops: Hop[]) {
  if (!ON || hops.length === 0) return;
  fetch(MAP_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ hops, at: Date.now() }),
    signal: AbortSignal.timeout(300),
  }).catch(() => {});
}

// "/dashboard/jobb" -> "app/dashboard/jobb/page.tsx". Same rule as Next.js file routing.
export function pageFile(pathname: string) {
  const clean = pathname.replace(/\/+$/, "");
  return clean ? `app${clean}/page.tsx` : "app/page.tsx";
}
