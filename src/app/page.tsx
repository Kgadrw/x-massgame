import { redirect } from "next/navigation";

/** Static redirect — avoid DB/cache (Date.now) during prerender. */
export default function HomePage() {
  redirect("/l/homehelp");
}
