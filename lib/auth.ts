// @map The login (Better Auth on D1): e-mail and password for the staff, and Glömt lösenord by e-mail.
// getSession() is what pages and Server Actions ask ("who is logged in?"); the browser talks to it through
// app/api/auth/[...all]/route.ts with lib/auth-client.ts. Public signup is off: staff are added with
// scripts/add-staff.mjs and set their own password through the reset link. Server only.
import { cache } from "react";
import { headers } from "next/headers";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { admin } from "better-auth/plugins";
import { ADMIN_OPTIONS } from "@/lib/accountRules";
import { getDb } from "@/lib/db";
import * as schema from "@/lib/db/schema";
import { sendMail } from "@/lib/mail";

// Secrets: .dev.vars locally, `npx wrangler secret put` on Cloudflare. The e-mail is lib/mail.ts (in dev without
// RESEND_API_KEY the reset link is written in the dev server's log instead).

// One Better Auth per request: the D1 binding belongs to the request (cache() keeps it to one).
export const getAuth = cache(() => {
  const env = getCloudflareContext().env;
  return betterAuth({
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL, // the live address, http://localhost:3000 in .dev.vars
    database: drizzleAdapter(getDb(), { provider: "sqlite", schema }),
    // The visitor's real address, set by Cloudflare. X-Forwarded-For (the default) can be written by anyone.
    advanced: { ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] } },
    emailAndPassword: {
      enabled: true,
      disableSignUp: true, // nobody makes their own account
      minPasswordLength: 10,
      // Glömt lösenord: the link to set a new password, valid one hour.
      resetPasswordTokenExpiresIn: 60 * 60,
      revokeSessionsOnPasswordReset: true, // a stolen phone is logged out by setting a new password
      sendResetPassword: async ({ user, url }) => {
        await sendMail({ to: user.email, subject: "Nytt lösenord", text: `Hej!\n\nTryck på länken för att välja ett nytt lösenord (gäller en timme):\n${url}\n\nBad du inte om det? Då kan du strunta i mejlet.` });
      },
    },
    user: {
      // Kept on the user row; input: false means no request from the browser can set them (only the server).
      // role, banned ... come from the admin plugin below.
      additionalFields: {
        first_name: { type: "string", required: false, input: false },
        last_name: { type: "string", required: false, input: false },
        phone: { type: "string", required: false, input: false },
        address: { type: "string", required: false, input: false },
        postal_code: { type: "string", required: false, input: false },
        city: { type: "string", required: false, input: false },
        // personnummer is on the user row too but NOT listed here on purpose: Better Auth returns every listed field,
        // also to an admin through /api/auth/admin/list-users. Mitt konto reads it from the table instead.
      },
    },
    plugins: [
      // Konton (Inställningar): only role "admin" may list, add, change the role of and spärra staff. A spärrad
      // account cannot log in and is logged out everywhere at once. "staff" has none of these rights.
      admin(ADMIN_OPTIONS), // lib/accountRules.ts, tested in tests/accounts.test.mjs
      nextCookies(), // lets Server Actions set the login cookie (kept last, as Better Auth asks)
    ],
  });
});

// Who is logged in for this request, or null. Asked by every dashboard page and Server Action.
// headers() first: it marks the page as per request, so Next never tries to build it ahead of time, where the
// Cloudflare bindings getAuth() needs do not exist (a page that only redirects, like /dashboard/forfragningar).
export const getSession = cache(async () => {
  const h = await headers();
  return getAuth().api.getSession({ headers: h });
});
