"use client";

import { useActionState } from "react";
import { registerAction } from "@/app/actions/auth";
import { SubmitButton } from "@/components/submit-button";
import { Alert, Field } from "@/components/ui";
import { EMPTY_FORM } from "@/lib/form-state";

export function RegisterForm() {
  const [state, action] = useActionState(registerAction, EMPTY_FORM);
  return (
    <form action={action} className="space-y-4">
      {state.error && <Alert>{state.error}</Alert>}
      <Field
        label="Naam"
        name="name"
        autoComplete="name"
        required
        autoFocus
        maxLength={80}
        defaultValue={state.values?.name}
        error={state.fieldErrors?.name}
        hint="Zo zien ontvangers van wie een verzending komt."
      />
      <Field
        label="E-mailadres"
        name="email"
        type="email"
        autoComplete="email"
        required
        defaultValue={state.values?.email}
        error={state.fieldErrors?.email}
      />
      <Field
        label="Wachtwoord"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        error={state.fieldErrors?.password}
        hint="Minimaal 8 tekens."
      />
      <SubmitButton size="lg" className="mt-2 w-full">
        Account aanmaken
      </SubmitButton>
    </form>
  );
}
