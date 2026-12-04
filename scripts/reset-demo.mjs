// @map Writes the nightly demo reset (lib/demoReset.mjs) to .wrangler/reset.sql, to try it on the local D1:
// npm run db:reset:local
import { writeFileSync } from "node:fs";
import { resetStatements } from "@/lib/demoReset.mjs";

writeFileSync(".wrangler/reset.sql", resetStatements().join("\n") + "\n");
console.log("-> .wrangler/reset.sql");
