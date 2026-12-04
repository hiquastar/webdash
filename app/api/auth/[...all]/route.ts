// @map The login's own address (/api/auth/...): sign in, sign out, Glömt lösenord and the reset link. Better Auth
// answers all of them (lib/auth.ts); the browser calls it through lib/auth-client.ts.
import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/lib/auth";
import { tooMany } from "@/lib/rateLimit";
import { DEMO_LOCKED, isDemo } from "@/lib/demo";

export const { GET, POST } = toNextJsHandler(async (request) => {
  const path = new URL(request.url).pathname;
  // Konton (Inställningar) changes accounts on the server only (app/dashboard/installningar/actions.ts), where the
  // rules hold (the last admin stays admin ...). Over the web these addresses would skip those rules: closed.
  if (path.includes("/api/auth/admin/")) return new Response("Not found", { status: 404 });
  // The public demo shares one login: nobody may change its password, e-mail or sessions for the next visitor.
  if (isDemo() && /\/(change-password|change-email|update-user|delete-user|request-password-reset|reset-password|revoke-)/.test(path)) {
    return Response.json({ message: DEMO_LOCKED }, { status: 403 });
  }
  // Guessing passwords, or sending reset e-mails in a loop: a few tries a minute per address.
  if (/\/(sign-in|request-password-reset|reset-password)/.test(path) && (await tooMany("LOGIN_LIMIT"))) {
    return Response.json({ message: "För många försök. Vänta en minut." }, { status: 429 });
  }
  return getAuth().handler(request);
});
