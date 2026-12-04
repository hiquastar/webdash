"use server";
// @map Logga ut: ends this device's login (Better Auth removes the session and its cookie) and goes to the login
// page. Used by the Logga ut button on Inställningar (app/dashboard/installningar/page.tsx).

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";

export async function logout() {
  // Only this phone or computer: the same person stays logged in on their other devices, maybe in the middle of a job.
  await getAuth().api.signOut({ headers: await headers() });
  // Forget the dashboard pages the phone keeps for 60 s (staleTimes), so Back after Logga ut
  // asks the server again and lands on the login page, instead of showing customers from memory.
  revalidatePath("/dashboard", "layout");
  redirect("/login");
}
