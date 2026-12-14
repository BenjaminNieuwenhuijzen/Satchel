import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/session";

/** Stuurt wie al is ingelogd door naar de app. Hoort binnen een <Suspense> te staan. */
export async function RedirectIfSignedIn() {
  if (await getCurrentUser()) redirect("/files");
  return null;
}
