// @map Opens the D1 database with Drizzle, and write(): the one way to change data. Server code only.
// Works in `next dev` too: initOpenNextCloudflareForDev in next.config.ts gives it the local D1 in .wrangler/.
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "./schema";

// A new Drizzle object per call is cheap: it only wraps the binding, it opens no connection.
export function getDb() {
  return drizzle(getCloudflareContext().env.DB, { schema });
}

// Who makes a change, for the Ändringslogg. auto: the app did it by itself after the person's tap.
export type Actor = { id: string | null; email: string | null; auto?: boolean };
// The logged in staff member (getSession().user in lib/auth.ts), as the Ändringslogg names them.
export const actorOf = (user: { id: string; email: string }): Actor => ({ id: user.id, email: user.email });

// The database's own words for a failed query (Drizzle keeps them in `cause`), to show staff what went wrong.
export function dbMessage(e: unknown) {
  const cause = (e as { cause?: unknown })?.cause;
  return cause instanceof Error ? cause.message : e instanceof Error ? e.message : String(e);
}
// Two refusals the app explains in its own words (the Postgres codes 23505 and 23503 before).
export const isUnique = (e: unknown) => dbMessage(e).includes("UNIQUE constraint failed"); // the value is taken
export const isInUse = (e: unknown) => dbMessage(e).includes("FOREIGN KEY constraint failed"); // other rows point at it

// Every insert, update and delete goes through here. The queries run as one batch: all or nothing, and no other
// request can run in between. The batch first tells the Ändringslogg triggers who is changing (audit_context),
// and empties that again at the end. A change made without write() is refused by the triggers.
// Gives the results of the given queries, in their order.
export async function write(actor: Actor, ...queries: BatchItem<"sqlite">[]) {
  const db = getDb();
  const results = await db.batch([
    db.delete(schema.auditContext),
    db.insert(schema.auditContext).values({ actor: actor.id, actor_email: actor.email, auto: actor.auto ?? false }),
    ...queries,
    db.delete(schema.auditContext),
  ]);
  return results.slice(2, -1);
}

// The next kundnummer or jobbnummer, given in the insert itself, so .returning() and the Ändringslogg line
// ("Skapad", Jobb #1042) have it at once. drizzle/0001_numbers.sql moves the counter on right after the insert.
// One insert per row: each row then sees the counter the row before it moved.
export const nextNo = (name: "customer_no" | "job_no") => sql`(SELECT last + 1 FROM counters WHERE name = ${name})`;

// Put inside a write() batch: the changes after it are marked Automatiskt in the Ändringslogg (done by the app
// itself after the person's change, like the next abonnemang visits).
export const autoFromHere = () => getDb().update(schema.auditContext).set({ auto: true });
