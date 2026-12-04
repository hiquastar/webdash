// @map The parts of Inställningar in three groups, each its own page. One list for the sidebar on a computer
// (components/dashboard/Sidebar.tsx) and the list page on a phone (app/dashboard/installningar/page.tsx).
import { Building2, CircleUserRound, History, Inbox, Palette, Repeat, Tags, Trash2, Users, type LucideIcon } from "lucide-react";

type SettingsItem = { href: string; label: string; note: string; icon: LucideIcon };

// admin: Förfrågningar and Konton are only listed for an admin (their pages and actions check again on the server).
export function settingsMenu(admin: boolean): { title: string; items: SettingsItem[] }[] {
  const base = "/dashboard/installningar";
  return [
    {
      title: "Företaget", // set up once, changed now and then
      items: [
        { href: `${base}/prislista`, label: "Prislista", note: "Pris per fönster, i flikar", icon: Tags },
        { href: `${base}/abonnemang`, label: "Abonnemang", note: "Planerna: hur ofta och vad som ingår", icon: Repeat },
        ...(admin
          ? [
              { href: `${base}/foretaget`, label: "Företagsuppgifter", note: "Telefon, e-post och adress på hemsidan", icon: Building2 },
              { href: `${base}/forfragningar`, label: "Inkorg", note: "Vart förfrågningar mejlas, SMS-avsändare", icon: Inbox },
            ]
          : []),
      ],
    },
    {
      title: "Personal", // each person's own, and who can log in
      items: [
        { href: `${base}/konto`, label: "Mitt konto", note: "Namn, telefon och adress", icon: CircleUserRound },
        { href: `${base}/utseende`, label: "Utseende", note: "Ljust, mörkt eller som enheten", icon: Palette },
        ...(admin ? [{ href: `${base}/konton`, label: "Konton", note: "Vem som kan logga in", icon: Users }] : []),
      ],
    },
    {
      title: "Kontroll", // when something went wrong: a job deleted by mistake, who changed what
      items: [
        { href: `${base}/papperskorg`, label: "Papperskorg", note: "Borttagna jobb, återställ", icon: Trash2 },
        { href: "/dashboard/logg", label: "Ändringslogg", note: "Vem ändrade vad och när", icon: History },
      ],
    },
  ];
}
