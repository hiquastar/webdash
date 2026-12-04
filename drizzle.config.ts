// @map Drizzle Kit settings. Used by `npm run db:generate` to turn lib/db/schema.ts into SQL migration files.
// Drizzle Kit only writes the files. Wrangler applies them to D1 (local or remote), so no keys are needed here.
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "sqlite",
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
});
