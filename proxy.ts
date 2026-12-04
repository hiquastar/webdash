// @map Runs before every page: sends a visitor without a login to /login, and in dev logs which page was opened.

import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
import { pageFile, trace } from "@/lib/trace";

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (process.env.NODE_ENV === "development") {
    // Prefetches happen in the background when links appear on screen. Only real visits light up.
    if (!request.headers.has("next-router-prefetch")) {
      const action = request.method === "POST" && request.headers.has("next-action");
      trace([
        { from: "browser", to: "proxy.ts", label: action ? "action" : "visit" },
        { from: "proxy.ts", to: pageFile(path) },
      ]);
    }
  }
  // No login cookie: straight to the login page. Only a quick look at the cookie, no database here: every page
  // and Server Action checks the login itself (getSession in lib/auth.ts), so a made-up cookie gets nowhere.
  // ?next= keeps where they were going (the link in a staff e-mail), so login lands there and not on Översikt.
  if (path.startsWith("/dashboard") && !getSessionCookie(request)) {
    return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(path + request.nextUrl.search)}`, request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
