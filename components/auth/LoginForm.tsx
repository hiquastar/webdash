"use client";
// @map Logga in for the staff (app/login/page.tsx), with Glömt lösenord: asks for a link to set a new password,
// sent by e-mail (lib/auth.ts). The link comes back to /login?token=..., where NewPasswordForm takes over.

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import PasswordInput from "@/components/auth/PasswordInput";

// next: the dashboard page to open after login (checked by app/login/page.tsx).
export default function LoginForm({ notice, next = "/dashboard" }: { notice?: string; next?: string }) {
  const router = useRouter();
  const [forgot, setForgot] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email"));

    if (forgot) {
      // The answer is the same whether the e-mail has an account or not, so nobody can test which ones do.
      const { error } = await authClient.requestPasswordReset({ email, redirectTo: "/login" });
      setLoading(false);
      if (error) setError(error.status === 429 ? "För många försök. Vänta en stund och försök igen." : "Kunde inte nå servern. Kolla nätet och försök igen.");
      else setSent(true);
      return;
    }

    const { error } = await authClient.signIn.email({ email, password: String(data.get("password")) });
    setLoading(false);
    if (error) {
      // 401: wrong e-mail or password. 403: the account is spärrat (Konton). 429: too many tries in a row.
      // Anything else (no signal, 500) is not the password's fault, so it must not say so.
      setError(
        error.status === 401
          ? "Fel e-post eller lösenord."
          : error.status === 403
            ? "Kontot är spärrat. Prata med en admin."
            : error.status === 429
            ? "För många försök. Vänta en stund och försök igen."
            : "Kunde inte nå servern. Kolla nätet och försök igen.",
      );
      return;
    }
    router.push(next);
    router.refresh();
  }

  const input =
    "min-h-12 w-full rounded-xl border-2 border-line bg-white px-4 text-base focus:border-brand focus:outline-none";
  const toggle = (to: boolean) => {
    setForgot(to);
    setError(null);
    setSent(false);
  };

  return (
    <form onSubmit={handleSubmit} className="flex w-full max-w-sm flex-col gap-4">
      <h2 className="font-display text-3xl font-bold">{forgot ? "Glömt lösenord" : "Logga in"}</h2>
      <p className="text-muted">{forgot ? "Vi mejlar en länk där du väljer ett nytt lösenord." : "För personal och administratörer."}</p>
      {notice && !forgot && <p role="status" className="text-sm font-semibold text-brand">{notice}</p>}

      <label htmlFor="email" className="font-semibold">E-post</label>
      <input id="email" name="email" type="email" autoComplete="email" required className={input} />

      {!forgot && (
        <>
          <label htmlFor="password" className="font-semibold">Lösenord</label>
          <PasswordInput id="password" name="password" autoComplete="current-password" required className={input} />
        </>
      )}

      {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
      {sent && (
        <p role="status" className="text-sm font-semibold text-brand">
          Om e-posten har ett konto kommer en länk inom en minut. Kolla även skräpposten.
        </p>
      )}

      <button type="submit" disabled={loading}
        className="mt-2 min-h-13 rounded-xl bg-ink text-lg font-bold text-white hover:bg-brand disabled:opacity-60">
        {loading ? (forgot ? "Skickar..." : "Loggar in...") : forgot ? "Skicka länk" : "Logga in"}
      </button>
      <button type="button" onClick={() => toggle(!forgot)} className="min-h-11 w-fit font-semibold text-muted hover:text-ink">
        {forgot ? "← Tillbaka till inloggningen" : "Glömt lösenord?"}
      </button>
    </form>
  );
}
