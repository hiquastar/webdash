// @map Loads the street list (.wrangler/streets.csv, made by scripts/gen_streets.py) into the D1 streets table,
// for the Adress suggestions in Ny bokning. Public OpenStreetMap data (ODbL), no customer data, so the live D1
// gets it too. Run: npm run db:streets (local) or npm run db:streets:remote (live). It replaces the whole list.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const file = ".wrangler/streets.csv";
if (!existsSync(file)) throw new Error(`${file} is missing: run python scripts/gen_streets.py ${file} first.`);

const esc = (s) => `'${s.replaceAll("'", "''")}'`;
// shortcut: a plain split, fine because gen_streets.py drops every street with a comma or a quote.
const rows = readFileSync(file, "utf8").trim().split(/\r?\n/).slice(1).map((l) => l.split(","));
if (rows.some((r) => r.length !== 4)) throw new Error(`${file}: every line must have 4 fields (name, postal_code, city, search).`);

const out = ["DELETE FROM streets;"];
// 300 rows per insert: well under D1's limit on the size of one statement.
for (let i = 0; i < rows.length; i += 300) {
  out.push(`INSERT INTO streets (name, postal_code, city, search) VALUES ${rows.slice(i, i + 300).map((r) => `(${r.map(esc).join(", ")})`).join(", ")};`);
}
writeFileSync(".wrangler/streets.sql", out.join("\n") + "\n");
console.log(`${rows.length} streets -> .wrangler/streets.sql`);
