// @map The D1 tables, written with Drizzle. Read by lib/db/index.ts and by drizzle-kit (drizzle.config.ts).
// Moved from the old Supabase (Postgres) tables to SQLite. Column names stayed the same, so the data could be copied as it was.
// `npm run db:generate` turns changes here into a new SQL file in drizzle/, then `npm run db:migrate:local`.
//
// How Postgres types became SQLite types (SQLite has only text, integer, real and blob):
// - uuid            -> text, made by crypto.randomUUID() when a row is added. Old ids are copied as they are.
// - timestamptz     -> text in UTC like "2026-11-14T23:10:51.123Z" (the same as Date.toISOString()),
//                      so sorting and comparing as text is in time order. Swedish time is made only when showing it.
// - date / time     -> text "2026-11-14" / "09:00:00".
// - boolean         -> integer 0 or 1 (Drizzle turns it into true or false).
// - jsonb, text[]   -> text holding JSON (Drizzle turns it into an object or array).
// - identity        -> integer primary key, or for customer_no and job_no a trigger (drizzle/0001_numbers.sql).
// Not here: RLS (step 5: checks in server code), the Ändringslogg triggers and the two counting functions (step 3).
import { relations, sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text, type SQLiteColumn } from "drizzle-orm/sqlite-core";
import type { Windows } from "@/lib/pricing";

// The current time in UTC, in the same shape as Date.toISOString().
const now = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;
const uuid = () => crypto.randomUUID();

// Times and days are compared as text, which is only in time order when every value has the same shape.
// These checks refuse any other shape, like Postgres' "2026-11-14 10:00:00+00" copied without converting.
// How: SQLite reads the value and writes it back in the one right shape; it must come out the same.
// `is` (not =) so an empty value passes, and a value SQLite cannot read (null from strftime) is refused.
// (D1 refuses long GLOB patterns, so a pattern per character does not work here.)
const isoTime = (name: string, column: SQLiteColumn) =>
  check(name, sql`strftime('%Y-%m-%dT%H:%M:%fZ', ${column}) is ${column}`);
const isoDay = (name: string, column: SQLiteColumn) => check(name, sql`date(${column}) is ${column}`);

// Services. Only "Fönsterputs" is active; the old ones stay so old jobs keep their name.
export const services = sqliteTable(
  "services",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    name: text().notNull(),
    price_sek: integer().notNull(),
    active: integer({ mode: "boolean" }).notNull().default(true),
  },
  (t) => [check("services_price", sql`${t.price_sek} >= 0`)],
);

// Customers. customer_no (kundnummer, from 1001) is given by a trigger, never twice.
export const customers = sqliteTable(
  "customers",
  {
    id: text().primaryKey().$defaultFn(uuid),
    name: text().notNull(), // the full name, written by the server from first_name and last_name
    first_name: text(),
    last_name: text(),
    email: text(),
    phone: text(),
    address: text(),
    postal_code: text(),
    city: text(),
    personnummer: text().unique(), // 12 digits, one customer per personnummer
    customer_no: integer().unique(),
    portkod: text(), // Åtkomst: the customer's own, later also changed on Mina sidor
    notis: text(),
    staff_note: text(), // Anteckning: staff only, a customer must never read it
    created_at: text().notNull().default(now),
  },
  (t) => [
    // SQLite has no regex: "12 characters and none of them is not a digit".
    check("customers_personnummer", sql`${t.personnummer} is null or (length(${t.personnummer}) = 12 and ${t.personnummer} not glob '*[^0-9]*')`),
    check("customers_first_name", sql`length(trim(${t.first_name})) between 1 and 80`),
    check("customers_last_name", sql`length(trim(${t.last_name})) between 1 and 80`),
    check("customers_staff_note", sql`length(${t.staff_note}) <= 1000`),
    isoTime("customers_created_at", t.created_at),
  ],
);

// The abonnemang plans staff edit in Inställningar. Renaming a plan renames it on every abonnemang (on update cascade).
export const plans = sqliteTable(
  "plans",
  {
    name: text().primaryKey(),
    interval_weeks: integer().notNull(),
    includes: text({ mode: "json" }).$type<string[]>().notNull().default(sql`'[]'`),
    sort: integer().notNull().default(0),
  },
  (t) => [
    check("plans_name", sql`length(trim(${t.name})) between 1 and 30`),
    check("plans_interval", sql`${t.interval_weeks} between 1 and 52`),
  ],
);

// One abonnemang per customer. A customer without one is an Engång customer.
export const subscriptions = sqliteTable(
  "subscriptions",
  {
    id: text().primaryKey().$defaultFn(uuid),
    customer_id: text()
      .notNull()
      .unique()
      .references(() => customers.id, { onDelete: "cascade" }),
    plan: text()
      .notNull()
      .references(() => plans.name, { onUpdate: "cascade" }),
    interval_weeks: integer().notNull(),
    price_sek: integer().notNull(), // per visit, after RUT
    includes: text({ mode: "json" }).$type<string[]>().notNull().default(sql`'[]'`),
    season: text().notNull().default("Helår"),
    status: text().notNull().default("active"),
    started_on: text().notNull().default(sql`(date('now'))`),
    cancelled_on: text(),
    paused_on: text(),
    // shortcut: no longer used (the app counts the rhythm from the visits themselves, usualStart in lib/when.ts) and
    // written by nothing; left because dropping a column with a CHECK rebuilds the table. Drop them with the next
    // migration that rebuilds subscriptions anyway.
    anchor_on: text(),
    anchor_time: text(),
    windows: text({ mode: "json" }).$type<Windows>(),
  },
  (t) => [
    check("subscriptions_interval", sql`${t.interval_weeks} between 1 and 52`),
    check("subscriptions_price", sql`${t.price_sek} >= 0`),
    check("subscriptions_season", sql`${t.season} in ('Helår', 'Säsong')`),
    check("subscriptions_status", sql`${t.status} in ('active', 'paused', 'cancelled')`),
    isoDay("subscriptions_started_on", t.started_on),
    isoDay("subscriptions_cancelled_on", t.cancelled_on),
    isoDay("subscriptions_paused_on", t.paused_on),
    isoDay("subscriptions_anchor_on", t.anchor_on),
    check("subscriptions_anchor_time", sql`time(${t.anchor_time}) is ${t.anchor_time}`),
  ],
);

// Bookings: one job at one time for one customer. A customer with bookings cannot be deleted
// (drizzle/0004_keep_customers.sql), so the cascade below only follows a delete made on purpose.
// job_no (Jobb #1042) is given by a trigger, like customer_no.
export const bookings = sqliteTable(
  "bookings",
  {
    id: text().primaryKey().$defaultFn(uuid),
    customer_id: text()
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    service_id: integer()
      .notNull()
      .references(() => services.id),
    // A visit of an abonnemang, empty for Engång. If the abonnemang goes, its old visits stay as history.
    subscription_id: text().references(() => subscriptions.id, { onDelete: "set null" }),
    starts_at: text().notNull(),
    price_sek: integer().notNull(), // what the customer pays, after RUT
    status: text().notNull().default("confirmed"),
    notes: text(),
    windows: text({ mode: "json" }).$type<Windows>(),
    job_no: integer().unique(),
    created_at: text().notNull().default(now),
  },
  (t) => [
    check("bookings_price", sql`${t.price_sek} >= 0`),
    check("bookings_status", sql`${t.status} in ('confirmed', 'in_progress', 'done', 'cancelled')`),
    isoTime("bookings_starts_at", t.starts_at),
    isoTime("bookings_created_at", t.created_at),
    index("bookings_subscription_id").on(t.subscription_id),
    // The calendar and Översikt always ask for a time range.
    index("bookings_starts_at").on(t.starts_at),
    index("bookings_customer_id").on(t.customer_id),
  ],
);

// Prislista tabs. "Resa" and "Övrigt" are never renamed or removed by the app.
export const priceSections = sqliteTable(
  "price_sections",
  {
    name: text().primaryKey(),
    sort: integer().notNull().default(0),
    frames: integer({ mode: "boolean" }).notNull().default(true), // "utan fönsterram" applies to this tab
  },
  (t) => [check("price_sections_name", sql`length(trim(${t.name})) between 1 and 40`)],
);

// Prislista rows. Never deleted (old jobs keep a copy), only hidden with active.
export const priceItems = sqliteTable(
  "price_items",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    section: text()
      .notNull()
      .references(() => priceSections.name, { onUpdate: "cascade" }),
    name: text().notNull(),
    price_out: integer().notNull(),
    price_in: integer(), // empty = no inside cleaning for this kind
    rut: integer({ mode: "boolean" }).notNull().default(true),
    rut_percent: integer().notNull().default(50),
    discount: integer({ mode: "boolean" }).notNull().default(false), // Övrigt: a Rabatt, not a Tillägg
    sort: integer().notNull().default(0),
    active: integer({ mode: "boolean" }).notNull().default(true),
  },
  (t) => [
    check("price_items_name", sql`length(trim(${t.name})) between 1 and 80`),
    check("price_items_out", sql`${t.price_out} between 0 and 100000`),
    check("price_items_in", sql`${t.price_in} between 0 and 100000`),
    check("price_items_rut_percent", sql`${t.rut_percent} in (30, 40, 50)`),
  ],
);

// Street list for the Adress suggestions (OpenStreetMap, no customer data).
// shortcut: a plain index helps "starts with" but not "a later word starts with" (Postgres used trigrams);
// fine for a few thousand streets, move to an FTS5 table if the search gets slow.
export const streets = sqliteTable(
  "streets",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    name: text().notNull(),
    postal_code: text(), // 5 digits, or empty when OSM has none
    city: text().notNull(),
    search: text().notNull(), // the name without å ä ö, lower case: "sodra tvargatan"
  },
  (t) => [
    check("streets_postal_code", sql`${t.postal_code} = '' or (length(${t.postal_code}) = 5 and ${t.postal_code} not glob '*[^0-9]*')`),
    index("streets_search").on(t.search),
  ],
);

// Ändringslogg. No foreign keys on purpose: a line stays when its row is deleted.
// Locked against update and delete by triggers in drizzle/0001_numbers.sql.
export const auditLog = sqliteTable(
  "audit_log",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    at: text().notNull().default(now),
    actor: text(),
    actor_email: text(),
    table_name: text().notNull(),
    action: text().notNull(),
    row_id: text().notNull(),
    customer_id: text(),
    booking_id: text(),
    label: text(),
    subject_at: text(),
    changes: text({ mode: "json" }).$type<Record<string, unknown>>().notNull(),
    auto: integer({ mode: "boolean" }).notNull().default(false),
    ref_no: integer(),
  },
  (t) => [
    check("audit_log_action", sql`${t.action} in ('insert', 'update', 'delete')`),
    isoTime("audit_log_at", t.at),
    isoTime("audit_log_subject_at", t.subject_at),
    index("audit_log_at").on(t.at),
    index("audit_log_actor").on(t.actor_email, t.at),
    index("audit_log_customer").on(t.customer_id, t.at),
    index("audit_log_booking").on(t.booking_id, t.at),
  ],
);

// Papperskorg: a deleted job, kept whole so it can be restored (Inställningar > Papperskorg). customer: the
// customer too, when the job was their last and they went with it. Not in the Ändringslogg itself: the delete
// and the restore of the job are (as a removed and a new job).
export const trash = sqliteTable(
  "trash",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    booking_id: text().notNull(),
    booking: text({ mode: "json" }).$type<typeof bookings.$inferSelect>().notNull(),
    customer: text({ mode: "json" }).$type<typeof customers.$inferSelect>(),
    deleted_at: text().notNull().default(now),
    deleted_by: text(), // the staff member's e-mail
  },
  (t) => [isoTime("trash_deleted_at", t.deleted_at), index("trash_deleted_at").on(t.deleted_at)],
);

// Who is making the change right now, read by the Ändringslogg triggers (drizzle/0003_audit.sql, made by
// scripts/audit-triggers.mjs). write() in lib/db/index.ts fills it at the start of each batch and empties it at
// the end, so it holds one row at most and only for that moment. A change with no row here is refused.
// auto: done by the app itself (the next abonnemang visits), quiet: not logged at all (the data move from Supabase).
// Booking requests from the public site (app/request.ts). Not company data until staff press Bekräfta, which
// books it through Ny bokning (createBooking sets confirmed and booking_id), so not in the Ändringslogg.
// The nightly backup workflow deletes open and declined ones after 30 days and empties the personnummer of
// confirmed ones then (the customer row has it). windows and price_sek: worked out on the server by quote().
export const bookingRequests = sqliteTable(
  "booking_requests",
  {
    id: text().primaryKey().$defaultFn(uuid),
    created_at: text().notNull().default(now),
    status: text().notNull().default("open"),
    first_name: text().notNull(),
    last_name: text().notNull(),
    phone: text().notNull(),
    email: text().notNull(),
    address: text().notNull(),
    postal_code: text().notNull(),
    city: text().notNull(),
    personnummer: text().notNull(),
    plan: text(), // the wished abonnemang plan, empty for Engång
    windows: text({ mode: "json" }).$type<Windows>().notNull(),
    price_sek: integer().notNull(),
    message: text(),
    booking_id: text(), // the job made by Bekräfta
    handled_by: text(), // who pressed Bekräfta or Avböj (e-mail)
    handled_at: text(),
  },
  (t) => [
    check("booking_requests_status", sql`${t.status} in ('open', 'confirmed', 'declined')`),
    isoTime("booking_requests_created_at", t.created_at),
    index("booking_requests_status").on(t.status, t.created_at),
  ],
);

// Company settings changed in Inställningar (admin): key -> value. Read with lib/settings.ts, which has the defaults.
export const settings = sqliteTable("settings", {
  key: text().primaryKey(),
  value: text().notNull(),
});

export const auditContext = sqliteTable("audit_context", {
  actor: text(),
  actor_email: text(),
  auto: integer({ mode: "boolean" }).notNull().default(false),
  quiet: integer({ mode: "boolean" }).notNull().default(false),
});

// The last customer_no and job_no given out. A number is never given twice, even after a delete
// (like a Postgres identity). A row copied with its own number moves the counter past it (drizzle/0001_numbers.sql).
export const counters = sqliteTable("counters", {
  name: text().primaryKey(),
  last: integer().notNull(),
});

// How the tables hang together, for db.query...findMany({ with: ... }). The names are the ones Supabase used
// (booking.customers, booking.services, customer.subscriptions ...), so the pages get the same shapes as before.
export const bookingsRelations = relations(bookings, ({ one }) => ({
  customers: one(customers, { fields: [bookings.customer_id], references: [customers.id] }),
  services: one(services, { fields: [bookings.service_id], references: [services.id] }),
  subscriptions: one(subscriptions, { fields: [bookings.subscription_id], references: [subscriptions.id] }),
}));
export const customersRelations = relations(customers, ({ one, many }) => ({
  subscriptions: one(subscriptions), // one abonnemang per customer (subscriptions.customer_id is unique)
  bookings: many(bookings),
}));
export const subscriptionsRelations = relations(subscriptions, ({ one }) => ({
  customers: one(customers, { fields: [subscriptions.customer_id], references: [customers.id] }),
}));
export const priceItemsRelations = relations(priceItems, ({ one }) => ({
  price_sections: one(priceSections, { fields: [priceItems.section], references: [priceSections.name] }),
}));

// ---- Login (Better Auth, lib/auth.ts) ----
// The field names are Better Auth's own (camelCase), the columns snake_case like the rest. Its times are Date
// objects (milliseconds), as Better Auth reads and writes them, not ISO text like the app's own tables.
// Public signup is off: a staff member is added with scripts/add-staff.mjs and sets a password with Glömt lösenord.
const ms = (name: string) => integer(name, { mode: "timestamp_ms" });
export const user = sqliteTable(
  "user",
  {
    id: text().primaryKey(),
    name: text().notNull(), // the full name, shown in the sidebar
    email: text().notNull().unique(),
    emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false),
    image: text(),
    createdAt: ms("created_at").notNull(),
    updatedAt: ms("updated_at").notNull(),
    // admin or staff. Only an admin changes it (Konton on Inställningar, Better Auth's admin plugin), never the
    // person themselves. Only an admin sees Konton; everything else is the same for both.
    role: text().notNull().default("staff"),
    // Spärrad (Konton): cannot log in, and was logged out everywhere when it was set. The admin plugin's columns.
    banned: integer({ mode: "boolean" }).default(false),
    banReason: text("ban_reason"),
    banExpires: ms("ban_expires"),
    // Konto: the staff member's own card (app/dashboard/installningar/konto).
    first_name: text(),
    last_name: text(),
    phone: text(),
    address: text(),
    postal_code: text(),
    city: text(),
    personnummer: text(), // 12 digits, like a customer's; only the person sees it (Mitt konto)
  },
  (t) => [check("user_role", sql`${t.role} in ('admin', 'staff')`)],
);
export const session = sqliteTable(
  "session",
  {
    id: text().primaryKey(),
    expiresAt: ms("expires_at").notNull(),
    token: text().notNull().unique(),
    createdAt: ms("created_at").notNull(),
    updatedAt: ms("updated_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    impersonatedBy: text("impersonated_by"), // the admin plugin's column (not used by the app)
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (t) => [index("session_user_id").on(t.userId)],
);
export const account = sqliteTable(
  "account",
  {
    id: text().primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: ms("access_token_expires_at"),
    refreshTokenExpiresAt: ms("refresh_token_expires_at"),
    scope: text(),
    password: text(), // the hashed password (scrypt), never the password itself
    createdAt: ms("created_at").notNull(),
    updatedAt: ms("updated_at").notNull(),
  },
  (t) => [index("account_user_id").on(t.userId)],
);
export const verification = sqliteTable(
  "verification",
  {
    id: text().primaryKey(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: ms("expires_at").notNull(),
    createdAt: ms("created_at").notNull(),
    updatedAt: ms("updated_at").notNull(),
  },
  (t) => [index("verification_identifier").on(t.identifier)],
);
