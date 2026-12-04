// @map /login: Logga in and Glömt lösenord (LoginForm). The reset e-mail's link comes back here with ?token=..., and
// then the page shows NewPasswordForm instead. ?klart=1: a new password was just saved.
// Already logged in: straight on to the dashboard, no second login.
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { DEMO_LOGIN, isDemo } from "@/lib/demo";
import LoginForm from "@/components/auth/LoginForm";
import NewPasswordForm from "@/components/auth/NewPasswordForm";

export const metadata = { title: "Logga in | Webdash" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token : "";
  // Where to go after login (?next= from proxy.ts). Only a dashboard page, so a link can never send staff elsewhere.
  const next = typeof sp.next === "string" && sp.next.startsWith("/dashboard") ? sp.next : "/dashboard";
  // A reset link (?token=) always shows its form; otherwise a valid login needs no new one.
  if (!token && (await getSession())) redirect(next);
  // Better Auth sends ?error=INVALID_TOKEN back when the link was too old or already used.
  const notice = sp.klart ? "Lösenordet är sparat. Logga in med det nya." : sp.error ? "Länken gäller inte längre. Be om en ny med Glömt lösenord." : undefined;
  return (
    <main className="flex min-h-screen flex-wrap">
      <section className="flex flex-[1_1_420px] flex-col justify-between gap-10 bg-ink p-10 text-white">
        <p className="font-display text-2xl font-extrabold tracking-tight">Webdash</p>
        <div className="flex max-w-md flex-col gap-4">
          <h1 className="font-display text-4xl font-extrabold tracking-tight text-balance md:text-5xl">
            Allt ditt företag behöver. På ett ställe.
          </h1>
          <p className="text-lg text-tint/80">Bokningar, schema, kunder och intäkter för hela teamet.</p>
        </div>
        <div className="flex flex-col gap-1 text-sm text-tint/80">
          {isDemo() && (
            <p>
              Demo login: <span className="font-semibold text-white">{DEMO_LOGIN.email}</span> /{" "}
              <span className="font-semibold text-white">{DEMO_LOGIN.password}</span>
            </p>
          )}
          <p className="text-tint/60">All data is made up and is reset every night.</p>
        </div>
      </section>

      <section className="flex flex-[999_1_480px] items-center justify-center px-6 py-12">
        {token ? <NewPasswordForm token={token} /> : <LoginForm notice={notice} next={next} />}
      </section>
    </main>
  );
}
