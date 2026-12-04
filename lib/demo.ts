// @map Demo mode for the public demo site (DEMO=1 in wrangler.jsonc "vars", or in .env.local for `next dev`).
// Anyone may log in with the shared demo account, so everything that changes accounts is closed (the auth route
// and the account Server Actions), and the data is put back every night (lib/demoReset.ts, worker.ts).
// Read from process.env: on Workers with nodejs_compat the vars are there, and tests can set it too.

export const isDemo = () => process.env.DEMO === "1";

// The shared login, shown on /login in demo mode.
export const DEMO_LOGIN = { email: "demo@example.com", password: "webdash-demo" };

export const DEMO_LOCKED = "Det här är en demo: konton kan inte ändras.";
