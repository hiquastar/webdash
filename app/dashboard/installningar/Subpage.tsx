// @map The frame of each Inställningar page (Prislista, Abonnemang, Konton, Papperskorg, Utseende, Mitt konto): the
// way back on a phone, the title, and the page's card with a line about it. Used by app/dashboard/installningar/*/page.tsx.
import Link from "next/link";
import { ChevronLeft } from "lucide-react";

type Props = {
  title: string;
  intro?: string;
  narrow?: boolean; // a small form (Mitt konto, Utseende) instead of the wide Prislista
  card?: boolean; // false: the content brings its own card (AccountCard)
  children: React.ReactNode;
};

export default function Subpage({ title, intro, narrow, card = true, children }: Props) {
  return (
    <div className={`flex ${narrow ? "max-w-xl" : "max-w-5xl"} flex-col gap-6 px-4 pt-6 pb-8 md:px-10 md:pt-9`}>
      <div className="flex flex-col gap-2">
        {/* Phones and tablets have no sidebar: the way back to the list of settings. */}
        <Link href="/dashboard/installningar" className="-ml-1 flex w-fit items-center gap-1 text-fg-muted hover:text-fg lg:hidden">
          <ChevronLeft size={18} aria-hidden /> Inställningar
        </Link>
        <h1 className="text-[34px] leading-none font-normal tracking-tight md:text-[40px]">{title}</h1>
      </div>
      {card ? (
        <section aria-label={title} className="flex flex-col gap-4 rounded-2xl border border-edge bg-surface p-5 md:p-6">
          {intro && <p className="text-sm text-fg-muted">{intro}</p>}
          {children}
        </section>
      ) : (
        children
      )}
    </div>
  );
}
