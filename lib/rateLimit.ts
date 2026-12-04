// @map How often one visitor (one IP address) may do something that sends an e-mail or tries a password: the
// public forms (app/request.ts, app/contact.ts) and the login (app/api/auth/[...all]/route.ts). The limits live in
// wrangler.jsonc ("ratelimits"): Cloudflare counts per address over 60 seconds, shared by every copy of the Worker.
// Server only.
import { headers } from "next/headers";
import { getCloudflareContext } from "@opennextjs/cloudflare";

type Limiter = { limit(o: { key: string }): Promise<{ success: boolean }> };

// True when this visitor has used up their tries for now. cf-connecting-ip is set by Cloudflare, never the browser.
// No limiter (a dev server without the binding) or no address (never on Cloudflare): let it through.
export async function tooMany(name: "FORM_LIMIT" | "LOGIN_LIMIT") {
  const limiter = (getCloudflareContext().env as unknown as Record<string, Limiter | undefined>)[name];
  const ip = (await headers()).get("cf-connecting-ip");
  if (!limiter || !ip) return false;
  return !(await limiter.limit({ key: ip })).success;
}
