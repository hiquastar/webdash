"use client";
// @map Nytt lösenord: the page the Glömt lösenord e-mail opens (/login?token=..., app/login/page.tsx). Sets the new
// password with the token from the link (one hour, once), then back to Logga in. Also how a new staff member
// sets their first password (scripts/add-staff.mjs makes the account without one).

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import PasswordInput from "@/components/auth/PasswordInput";

const MIN = 10; // the same as minPasswordLength in lib/auth.ts

export default function NewPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const password = String(data.get("password"));
    // Checked here for a quick answer; the server checks the length again.
    if (password.length < MIN) return setError(`Lösenordet måste ha minst ${MIN} tecken.`);
    if (password !== String(data.get("again"))) return setError("Lösenorden är inte lika.");
    setLoading(true);
    setError(null);
    const { error } = await authClient.resetPassword({ newPassword: password, token });
    setLoading(false);
    if (error) {
      setError(error.status === 400 ? "Länken gäller inte längre. Be om en ny med Glömt lösenord." : "Kunde inte spara. Försök igen.");
      return;
    }
    router.replace("/login?klart=1");
  }

  const input =
    "min-h-12 w-full rounded-xl border-2 border-line bg-white px-4 text-base focus:border-brand focus:outline-none";
  return (
    <form onSubmit={handleSubmit} className="flex w-full max-w-sm flex-col gap-4">
      <h2 className="font-display text-3xl font-bold">Nytt lösenord</h2>
      <p className="text-muted">Minst {MIN} tecken. Ett långt lösenord som är lätt att minnas är bäst.</p>

      <label htmlFor="password" className="font-semibold">Nytt lösenord</label>
      {/* Each field has its own eye, so the two can be compared before saving. */}
      <PasswordInput id="password" name="password" autoComplete="new-password" required minLength={MIN} className={input} />
      <label htmlFor="again" className="font-semibold">Samma lösenord igen</label>
      <PasswordInput id="again" name="again" autoComplete="new-password" required minLength={MIN} className={input} />

      {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
      <button type="submit" disabled={loading}
        className="mt-2 min-h-13 rounded-xl bg-ink text-lg font-bold text-white hover:bg-brand disabled:opacity-60">
        {loading ? "Sparar..." : "Spara lösenordet"}
      </button>
    </form>
  );
}
