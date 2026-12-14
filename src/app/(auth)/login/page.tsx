import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { RedirectIfSignedIn } from "@/components/redirect-if-signed-in";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Inloggen" };

export default function LoginPage() {
  return (
    <>
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>
      <h1 className="font-display text-[1.75rem] font-semibold leading-tight">Welkom terug</h1>
      <p className="mt-1.5 mb-7 text-[15px] text-muted">Log in om verder te gaan met je bestanden.</p>
      <LoginForm />
      <p className="mt-7 text-center text-sm text-muted">
        Nog geen account?{" "}
        <Link href="/register" className="font-medium text-accent underline-offset-4 hover:underline">
          Maak er gratis een aan
        </Link>
      </p>
    </>
  );
}
