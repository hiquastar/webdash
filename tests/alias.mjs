// @map Test helper: teaches plain Node the "@/" import alias that Next.js and TypeScript use.
// Loaded by `npm test` (node --import ./tests/alias.mjs --test), so lib files that import "@/lib/..." (and JSON data) can be tested.

import { registerHooks } from "node:module";
import { existsSync, readFileSync, statSync } from "node:fs";

const root = new URL("../", import.meta.url); // the repo folder

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const base = new URL(specifier.slice(2), root).href;
      // "@/lib/jobs" can be lib/jobs.ts, lib/jobs.tsx or lib/jobs/index.ts, like TypeScript looks for it.
      for (const ending of ["", ".ts", ".tsx", "/index.ts"]) {
        const url = new URL(base + ending);
        if (existsSync(url) && statSync(url).isFile()) return nextResolve(url.href, context);
      }
    }
    // "next/headers" and "next/cache" are found by Next.js's own bundler; plain Node needs the file name.
    if (specifier === "next/headers" || specifier === "next/cache") return nextResolve(`${specifier}.js`, context);
    return nextResolve(specifier, context);
  },
  // A JSON file imported without `with { type: "json" }` (lib/data/postnummer.json, the way Next.js reads it):
  // plain Node refuses that, so it is handed over as a module whose default export is the data.
  load(url, context, nextLoad) {
    if (url.startsWith("file:") && url.endsWith(".json")) {
      return { format: "module", source: `export default ${readFileSync(new URL(url), "utf8")};`, shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});
