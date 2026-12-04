// @map Utseende (/dashboard/installningar/utseende): light, dark or as the device (ThemePicker, the theme cookie).
// Listed under Personal in the Inställningar menu (menu.ts).
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import ThemePicker from "@/app/dashboard/installningar/ThemePicker";
import Subpage from "@/app/dashboard/installningar/Subpage";

export const metadata: Metadata = { title: "Utseende" };

export default async function LookPage() {
  if (!(await getSession())) redirect("/login");
  // No cookie means "follow the device" (the same rule as app/dashboard/layout.tsx).
  const cookie = (await cookies()).get("theme")?.value;
  const theme = cookie === "light" || cookie === "dark" ? cookie : "system";
  return (
    <Subpage title="Utseende" intro="Ljust, mörkt eller som enheten." narrow>
      <ThemePicker initial={theme} />
    </Subpage>
  );
}
