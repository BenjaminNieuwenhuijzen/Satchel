"use client";

import { useActionState } from "react";
import { loginAction } from "@/app/actions/auth";
import { SubmitButton } from "@/components/submit-button";
import { Alert, Field } from "@/components/ui";
import { EMPTY_FORM } from "@/lib/form-state";

export function LoginForm() {
  const [state, action] = useActionState(loginAction, EMPTY_FORM);
  return (
    <form action={action} className="space-y-4">
      {state.error && <Alert>{state.error}</Alert>}
      <Field
        label="E-mailadres"
        name="email"
        type="email"
        autoComplete="email"
        required
        autoFocus
        defaultValue={state.values?.email}
      />
      <Field
        label="Wachtwoord"
        name="password"
        type="password"
        autoComplete="current-password"
        required
      />
      <SubmitButton size="lg" className="mt-2 w-full">
        Inloggen
      </SubmitButton>
    </form>
  );
}
