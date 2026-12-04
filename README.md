# webdash

A booking and admin dashboard for a small service company (window cleaning), built for staff who mostly work from a phone.

**Live demo: https://webdash.hiqualabs.workers.dev** (log in with `demo@example.com` / `webdash-demo`). The data is reset every night.

**This is a demo.** It is a copy of a dashboard I built for a real company. Every company detail, logo, customer, address and secret has been removed or replaced with made-up data. The UI is in Swedish, because the real users are Swedish.

## Screenshots

All names, prices and dates below are made-up demo data.

![Overview, light theme](docs/screenshots/overview-light.png)

| Jobs, dark theme | Customers, light theme |
|---|---|
| ![Jobs, dark](docs/screenshots/jobs-dark.png) | ![Customers](docs/screenshots/customers-light.png) |
| **Change log** | **Overview, dark theme** |
| ![Change log](docs/screenshots/log-light.png) | ![Overview, dark](docs/screenshots/overview-dark.png) |

On a phone, with the floating tab bar:

<p>
  <img src="docs/screenshots/phone-overview.png" alt="Overview on a phone" width="260">
  <img src="docs/screenshots/phone-jobs.png" alt="Jobs on a phone" width="260">
</p>

## What it does

- **Översikt (Overview):** revenue card with a sparkline, the next job and today's list.
- **Jobb (Jobs):** week and month calendar, filters, search, and a list of jobs that need attention.
- **Kunder (Customers):** customer list and details, with subscriptions (abonnemang) that keep the next 4 visits booked.
- **Ny bokning (New booking):** pick windows from a price list, a custom time wheel, and a price worked out on the server, with Swedish RUT tax deduction.
- **Förfrågningar (Requests):** booking requests that staff confirm or decline. Confirming can send an SMS.
- **Ändringslogg (Change log):** every change, with who made it and when. Written by SQLite triggers, so nothing can skip it.
- **Papperskorg (Trash):** deleted jobs can be restored for 90 days.
- **Accounts and roles:** admin and staff, no public signup, light and dark theme.

## Stack

- Next.js 16 (App Router, Server Components, Server Actions), React 19, TypeScript, Tailwind CSS v4
- Cloudflare Workers through OpenNext, Cloudflare D1 (SQLite) with Drizzle ORM
- Better Auth (e-mail and password, roles)
- Tests with Node's own test runner (`tests/*.test.mjs`)

## Run it locally

Needs Node 20 or newer.

```bash
npm install
cp .dev.vars.example .dev.vars        # then set BETTER_AUTH_SECRET to a long random string
npm run cf-typegen                    # types for the Cloudflare bindings
npm run db:migrate:local              # tables in the local D1
npm run db:demo                       # 40 made-up customers with jobs and subscriptions
npm run staff:add -- demo@example.com "Demo Admin" admin
npm run dev                           # http://localhost:3000
```

The account has no password yet. On `/login`, press **Glömt lösenord** (forgot password). Without an e-mail key, the reset link is printed in the dev server's log. Open it and pick a password.

## Checks

```bash
npx tsc --noEmit && npx eslint && npm test
```

## Demo mode

`wrangler.jsonc` sets `DEMO=1` for the public demo (`lib/demo.ts`):

- `/login` shows the shared demo login.
- Nobody can change the demo account: password, e-mail, Mitt konto and Konton are locked.
- Every night at 03:00 UTC a cron puts all data back (`worker.ts`, `lib/demoReset.mjs`). Try it locally with `npm run db:reset:local`.

Remove `DEMO` from `wrangler.jsonc` to run it as a normal app.

## Deploy (optional)

1. `npx wrangler d1 create webdash`, then paste the id into `wrangler.jsonc`.
2. `npm run db:migrate:remote`
3. `npx wrangler secret put BETTER_AUTH_SECRET` and `npx wrangler secret put BETTER_AUTH_URL`
4. `npm run deploy`

E-mail (Resend) and SMS (46elks) are optional. Without their keys the app still works: e-mails are printed in the log and no SMS is sent.

## Data

All demo data is made up: `@example.com` e-mails, test personal numbers (`19121212-1212` style) and phone numbers from the range kept for films and tests. The postcode list in `lib/data/` is public data.
