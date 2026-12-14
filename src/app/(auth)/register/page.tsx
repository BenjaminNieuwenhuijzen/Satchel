import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { RedirectIfSignedIn } from "@/components/redirect-if-signed-in";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Account aanmaken" };

export default function RegisterPage() {
  return (
    <>
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>
      <h1 className="font-display text-[1.75rem] font-semibold leading-tight">Maak je account aan</h1>
      <p className="mt-1.5 mb-7 text-[15px] text-muted">
        Gratis beginnen: 2 GB opslag en 100 conversies per maand.
      </p>
      <RegisterForm />
      <p className="mt-7 text-center text-sm text-muted">
        Heb je al een account?{" "}
        <Link href="/login" className="font-medium text-accent underline-offset-4 hover:underline">
          Log in
        </Link>
      </p>
    </>
  );
}
