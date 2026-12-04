// @map One e-mail through Resend's HTTP API (no package needed). Used by the login (lib/auth.ts: Glömt lösenord,
// new staff), the contact form (app/contact.ts) and booking requests from the site (app/request.ts). Server only.
// Secrets RESEND_API_KEY and MAIL_FROM: .dev.vars locally, `npx wrangler secret put` on Cloudflare.
import { getCloudflareContext } from "@opennextjs/cloudflare";

type Env = CloudflareEnv & { RESEND_API_KEY?: string; MAIL_FROM?: string };
type Mail = { to: string; subject: string; text: string; replyTo?: string };

// The site's own address (https://example.com live, http://localhost:3000 in .dev.vars), for links in a mail.
export const siteUrl = () => getCloudflareContext().env.BETTER_AUTH_URL ?? "";

// Without a key the dev server prints the e-mail instead, so it can be tried locally. In production a missing
// key or a refused send is an error (thrown), never a silent "sent".
export async function sendMail({ to, subject, text, replyTo }: Mail) {
  const env = getCloudflareContext().env as Env;
  if (!env.RESEND_API_KEY) {
    if (process.env.NODE_ENV === "development") return console.log(`\n[e-post till ${to}] ${subject}\n${text}\n`);
    throw new Error("RESEND_API_KEY saknas: e-post kan inte skickas.");
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    // The company's own sender (the domain verified in Resend, EU region). "Svara" goes to replyTo when given.
    body: JSON.stringify({ from: env.MAIL_FROM, to, subject, text, ...(replyTo && { reply_to: replyTo }) }),
  });
  if (!res.ok) throw new Error(`E-posten kunde inte skickas (${res.status}).`);
}
