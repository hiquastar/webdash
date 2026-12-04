// @map The root address. This demo has no public site, so "/" goes straight to the dashboard
// (proxy.ts sends anyone without a login on to /login).
import { redirect } from "next/navigation";

export default function Home() {
  redirect("/dashboard");
}
