// @map Inställningar (/dashboard/installningar): the list of settings in three groups (menu.ts), each part its own
// page, like a phone's Settings app, plus Logga ut. Linked from the gear on the PC rail and in the phone tab bar.
// On a computer the same groups are in the sidebar (components/dashboard/Sidebar.tsx).

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ChevronRight, LogOut } from "lucide-react";
import { getSession } from "@/lib/auth";
import { logout } from "@/app/dashboard/logout";
import { settingsMenu } from "@/app/dashboard/installningar/menu";

export const metadata: Metadata = { title: "Inställningar" };

export default async function SettingsPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const groups = settingsMenu(session.user.role === "admin");

  return (
    <div className="flex max-w-xl flex-col gap-6 px-4 pt-6 pb-8 md:px-10 md:pt-9">
      <h1 className="text-[34px] leading-none font-normal tracking-tight md:text-[40px]">Inställningar</h1>

      {groups.map((g) => (
        <section key={g.title} aria-labelledby={`group-${g.title}`} className="flex flex-col gap-2">
          <h2 id={`group-${g.title}`} className="px-1 text-sm text-fg-muted">{g.title}</h2>
          <ul className="divide-y divide-edge overflow-hidden rounded-2xl border border-edge bg-surface">
            {g.items.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="press flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-fg/5">
                  <item.icon size={20} strokeWidth={1.8} aria-hidden className="shrink-0 text-fg-muted" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span>{item.label}</span>
                    {/* Mitt konto shows who is logged in, the others what is there. */}
                    <span className="truncate text-sm text-fg-muted">{item.label === "Mitt konto" ? `Inloggad som ${session.user.email}` : item.note}</span>
                  </span>
                  <ChevronRight size={18} aria-hidden className="shrink-0 text-fg-subtle" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {/* A real form: Logga ut works even before JavaScript has loaded. */}
      <form action={logout}>
        <button type="submit" className="press flex h-11 items-center gap-2 rounded-xl border border-edge-strong px-4 hover:bg-fg/5">
          <LogOut size={18} strokeWidth={1.8} aria-hidden /> Logga ut
        </button>
      </form>
    </div>
  );
}
