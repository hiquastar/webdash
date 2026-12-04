"use client";
// @map A password field with an eye button to show what was typed, so a typo can be seen before sending.
// Used on Logga in (LoginForm.tsx) and Nytt lösenord (NewPasswordForm.tsx, both fields).

import { useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";

export default function PasswordInput({ className = "", ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      {/* pr-14: the text never runs under the eye. */}
      <input {...props} type={show ? "text" : "password"} className={`${className} pr-14`} />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? "Dölj lösenordet" : "Visa lösenordet"}
        aria-pressed={show}
        title={show ? "Dölj" : "Visa"}
        className="absolute inset-y-0 right-1 my-auto flex size-11 items-center justify-center rounded-lg text-muted hover:text-ink"
      >
        {show ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
      </button>
    </div>
  );
}
