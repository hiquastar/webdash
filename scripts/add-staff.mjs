// @map Adds a staff member who can log in to the dashboard (public signup is off, lib/auth.ts). The account has no
// password: the person opens /login, presses Glömt lösenord and sets their own from the e-mailed link.
// Run: npm run staff:add -- anna@firma.se "Anna Svensson" staff          (local D1)
//      npm run staff:add -- anna@firma.se "Anna Svensson" admin --remote (live D1)
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const remote = args.includes("--remote");
const [email, name, role = "staff"] = args.filter((a) => a !== "--remote");
const fail = (message) => {
  console.error(`${message}\nAnvändning: npm run staff:add -- e-post "Förnamn Efternamn" [staff|admin] [--remote]`);
  process.exit(1);
};
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email ?? "")) fail("Ogiltig e-post.");
if (!name?.trim()) fail("Namnet saknas.");
if (!["staff", "admin"].includes(role)) fail("Rollen ska vara staff eller admin.");

const esc = (s) => `'${s.replaceAll("'", "''")}'`;
const now = Date.now();
const sql = `INSERT INTO user (id, name, email, email_verified, created_at, updated_at, role) VALUES (${esc(crypto.randomUUID())}, ${esc(name.trim())}, ${esc(email.trim().toLowerCase())}, 0, ${now}, ${now}, ${esc(role)});`;
writeFileSync(".wrangler/add-staff.sql", sql + "\n");
// The local wrangler from node_modules; shell: true lets Windows find npx.cmd.
execFileSync("npx", ["wrangler", "d1", "execute", "webdash", remote ? "--remote" : "--local", "--file", ".wrangler/add-staff.sql"], {
  stdio: "inherit",
  shell: true,
});
console.log(`\n${email} kan nu logga in efter att ha valt ett lösenord: /login > Glömt lösenord.`);
