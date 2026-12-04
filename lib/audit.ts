// @map The Ändringslogg in words: who, exactly when, and what changed (old -> new), from the lines the database
// writes (the triggers in drizzle/0003_audit.sql, made by scripts/audit-triggers.mjs). Pure functions, used by app/dashboard/logg/page.tsx. Tested in tests/audit.test.mjs.

import { kr } from "@/lib/pricing";
import { STATUS, isStatus } from "@/lib/status";

export type AuditRow = {
  id: number;
  at: string;
  actor_email: string | null;
  table_name: string;
  action: "insert" | "update" | "delete";
  row_id: string;
  customer_id: string | null;
  booking_id: string | null;
  label: string | null;
  subject_at: string | null;
  changes: Record<string, unknown>;
  auto?: boolean; // done by the app itself after the person's change (missing before the column existed)
  ref_no?: number | null; // the job's or customer's own number ("Jobb #1042", "Kund #1100"), saved at the time
};

// What one group in the log is about, its heading: "Jobb #1042", "Kund #1100", "Abonnemang", "Prislista" ...
export function subjectTitle(row: Pick<AuditRow, "table_name" | "ref_no">) {
  const no = row.ref_no ? ` #${row.ref_no}` : "";
  const name: Record<string, string> = {
    bookings: `Jobb${no}`,
    customers: `Kund${no}`,
    subscriptions: "Abonnemang",
    price_items: "Prislista",
    price_sections: "Prislista, flik",
    plans: "Plan",
  };
  return name[row.table_name] ?? row.table_name;
}

// The log lines grouped by what they are about (one job, one customer ...), in the order of their newest change,
// so a job whose status was changed three times shows once with its three changes inside.
export function groupBySubject<T extends Pick<AuditRow, "table_name" | "row_id">>(rows: T[]) {
  const groups = new Map<string, T[]>();
  for (const r of rows) {
    const key = `${r.table_name}:${r.row_id}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return [...groups.values()];
}

// The filter chips: what kind of thing changed, and the tables behind each.
export const KINDS = {
  jobb: { label: "Jobb", tables: ["bookings"] },
  kunder: { label: "Kunder", tables: ["customers"] },
  abonnemang: { label: "Abonnemang", tables: ["subscriptions"] },
  prislista: { label: "Prislista", tables: ["price_items", "price_sections"] },
  planer: { label: "Planer", tables: ["plans"] },
} as const;
type Kind = keyof typeof KINDS;
export const isKind = (v: string | undefined): v is Kind => !!v && Object.hasOwn(KINDS, v);

// What a line is about, in the words of the title ("Ändrade jobb").
const NOUN: Record<string, string> = {
  bookings: "jobb",
  customers: "kund",
  subscriptions: "abonnemang",
  price_items: "rad i prislistan",
  price_sections: "flik i prislistan",
  plans: "plan",
};
const VERB = { insert: "Skapade", update: "Ändrade", delete: "Tog bort" } as const;

// The fields worth showing, by table, in this order. Ids and bookkeeping columns are left out.
const FIELDS: Record<string, Record<string, string>> = {
  bookings: { status: "Status", starts_at: "Tid", price_sek: "Pris", windows: "Fönster", notes: "Anteckning" },
  customers: {
    first_name: "Förnamn",
    last_name: "Efternamn",
    personnummer: "Personnummer",
    phone: "Telefon",
    email: "E-post",
    address: "Adress",
    postal_code: "Postnummer",
    city: "Ort",
    portkod: "Portkod",
    notis: "Notis",
    staff_note: "Anteckning",
  },
  subscriptions: {
    status: "Status",
    plan: "Plan",
    interval_weeks: "Intervall",
    season: "Period",
    price_sek: "Pris per besök",
    includes: "Ingår",
    windows: "Fönster",
    started_on: "Start",
    paused_on: "Pausad",
    cancelled_on: "Uppsagd",
  },
  price_items: { name: "Namn", section: "Flik", price_out: "Pris", price_in: "Invändigt", rut: "RUT", rut_percent: "RUT-andel", discount: "Rabatt", active: "Visas" },
  price_sections: { name: "Namn", frames: "Utan fönsterram" },
  plans: { name: "Namn", interval_weeks: "Intervall", includes: "Ingår" },
};

const SUB_STATUS: Record<string, string> = { active: "Aktiv", paused: "Pausad", cancelled: "Uppsagd" };
const MONEY = new Set(["price_sek", "price_out", "price_in"]);
const when = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Stockholm",
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const stampFormat = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Stockholm",
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

// The exact moment of a change, in Swedish time with seconds: "tis 20 okt. 2026 14:32:05".
export const stamp = (iso: string) => stampFormat.format(new Date(iso));
// When a job is: "mån 19 okt. 2026 09:30".
export const jobTime = (iso: string) => when.format(new Date(iso));

// Who did it: the name part of the e-mail ("anna@..." -> "Anna"). No e-mail: changed straight in Supabase.
export function actorName(email: string | null) {
  if (!email) return "Supabase (admin)";
  const name = email.split("@")[0].split(/[._-]/)[0];
  return name.charAt(0).toUpperCase() + name.slice(1);
}

// The windows of a job or abonnemang in short: "Ordinarie fönster ×5, Fast spröjs ×10".
function windowsText(value: unknown) {
  const lines = (value as { lines?: { name: string; qty: number }[] } | null)?.lines ?? [];
  return lines.length ? lines.map((l) => `${l.name} ×${l.qty}`).join(", ") : "inga";
}

// One value the way staff would say it.
function show(table: string, field: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "tomt";
  if (field === "status") {
    const v = String(value);
    return table === "bookings" && isStatus(v) ? STATUS[v].label : (SUB_STATUS[v] ?? v);
  }
  if (MONEY.has(field)) return kr.format(Number(value));
  if (field === "starts_at") return jobTime(String(value));
  if (field === "interval_weeks") return `var ${value}:e vecka`;
  if (field === "rut_percent") return `${value} %`;
  if (field === "windows") return windowsText(value);
  if (typeof value === "boolean") return value ? "Ja" : "Nej";
  if (Array.isArray(value)) return value.length ? value.join(", ") : "inget";
  return String(value);
}

// field and the raw values: so the page can draw a job's status with its coloured dot.
export type Line = { label: string; from?: string; to?: string; field: string; rawFrom?: unknown; rawTo?: unknown };

// A log line as a title and its details. A change lists old -> new for each changed field; a new row lists what
// it was made with; a removed row lists what it had.
export function describe(row: AuditRow): { title: string; lines: Line[] } {
  const fields = FIELDS[row.table_name] ?? {};
  const title = `${VERB[row.action]} ${NOUN[row.table_name] ?? row.table_name}`;
  const lines: Line[] = [];
  for (const [field, label] of Object.entries(fields)) {
    if (!(field in row.changes)) continue;
    const value = row.changes[field];
    if (row.action === "update") {
      const [from, to] = value as [unknown, unknown];
      lines.push({ label, field, from: show(row.table_name, field, from), to: show(row.table_name, field, to), rawFrom: from, rawTo: to });
    } else if (value !== null && value !== "" && !(Array.isArray(value) && !value.length)) {
      const text = show(row.table_name, field, value);
      lines.push(row.action === "insert" ? { label, field, to: text, rawTo: value } : { label, field, from: text, rawFrom: value });
    }
  }
  return { title, lines };
}
