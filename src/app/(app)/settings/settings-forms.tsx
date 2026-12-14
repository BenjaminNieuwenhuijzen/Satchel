"use client";

import { useActionState } from "react";
import {
  changePasswordAction,
  deleteAccountAction,
  updateProfileAction,
} from "@/app/actions/settings";
import { SubmitButton } from "@/components/submit-button";
import { Alert, Field } from "@/components/ui";
import { EMPTY_FORM } from "@/lib/form-state";

export function ProfileForm({ name, email }: { name: string; email: string }) {
  const [state, action] = useActionState(updateProfileAction, EMPTY_FORM);
  return (
    <form action={action} className="space-y-4">
      {state.success && <Alert tone="ok">{state.success}</Alert>}
      <Field
        label="Naam"
        name="name"
        required
        maxLength={80}
        autoComplete="name"
        defaultValue={state.values?.name ?? name}
        error={state.fieldErrors?.name}
      />
      <Field label="E-mailadres" name="email" value={email} readOnly disabled hint="Je e-mailadres kun je nog niet wijzigen." />
      <SubmitButton>Opslaan</SubmitButton>
    </form>
  );
}

export function PasswordForm() {
  const [state, action] = useActionState(changePasswordAction, EMPTY_FORM);
  return (
    <form action={action} className="space-y-4">
      {state.error && <Alert>{state.error}</Alert>}
      {state.success && <Alert tone="ok">{state.success}</Alert>}
      <Field
        label="Huidig wachtwoord"
        name="current"
        type="password"
        required
        autoComplete="current-password"
        error={state.fieldErrors?.current}
      />
      <Field
        label="Nieuw wachtwoord"
        name="password"
        type="password"
        required
        minLength={8}
        autoComplete="new-password"
        error={state.fieldErrors?.password}
        hint="Minimaal 8 tekens."
      />
      <SubmitButton>Wachtwoord wijzigen</SubmitButton>
    </form>
  );
}

export function DeleteAccountForm() {
  const [state, action] = useActionState(deleteAccountAction, EMPTY_FORM);
  return (
    <form action={action} className="space-y-4">
      {state.error && <Alert>{state.error}</Alert>}
      <Field
        label="Bevestig met je wachtwoord"
        name="password"
        type="password"
        required
        autoComplete="current-password"
        error={state.fieldErrors?.password}
      />
      <SubmitButton variant="danger">Account definitief verwijderen</SubmitButton>
    </form>
  );
}
