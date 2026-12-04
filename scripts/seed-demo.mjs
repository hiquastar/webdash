// @map Demo data for the LOCAL D1 (the statements come from lib/demoData.mjs).
// Run: npm run db:demo   (writes .wrangler/demo.sql, then loads it into the local D1 only, never --remote).
// Safe to run again: it first removes every demo customer (e-mail @example.com) with their jobs and abonnemang.
// Addresses: real streets from .wrangler/streets.csv (scripts/gen_streets.py) when it is there.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { demoStatements } from "@/lib/demoData.mjs";

// shortcut: a plain split, fine because gen_streets.py drops every street with a comma or a quote.
const streetsFile = ".wrangler/streets.csv";
const streets = existsSync(streetsFile)
  ? readFileSync(streetsFile, "utf8").trim().split(/\r?\n/).slice(1).map((l) => {
      const [name, postal_code, city, search] = l.split(",");
      return { name, postal_code, city, search };
    })
  : [];
const { statements, jobs } = demoStatements(streets);
writeFileSync(".wrangler/demo.sql", ["-- Made by scripts/seed-demo.mjs. Local D1 only.", ...statements].join("\n") + "\n");
console.log(`40 customers, ${jobs} jobs, ${streets.length} streets -> .wrangler/demo.sql`);
