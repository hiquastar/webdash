// @map /dashboard/forfragningar: the address in the staff e-mail about a booking request. The list itself is the
// Förfrågningar tab on Jobb (app/dashboard/jobb/page.tsx), so this only sends you there.
import { redirect } from "next/navigation";

export default function RequestsPage() {
  redirect("/dashboard/jobb?flik=forfragningar");
}
