"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/submit-button";
import { Alert, Field } from "@/components/ui";
import { EMPTY_FORM, type FormState } from "@/lib/form-state";

export function UnlockForm({
  action,
}: {
  action: (previous: FormState, formData: FormData) => Promise<FormState>;
}) {
  const [state, formAction] = useActionState(action, EMPTY_FORM);
  return (
    <form action={formAction} className="space-y-4">
      {state.error && <Alert>{state.error}</Alert>}
      <Field label="Wachtwoord" name="password" type="password" required autoFocus autoComplete="off" />
      <SubmitButton size="lg" className="w-full">
        Bestanden bekijken
      </SubmitButton>
    </form>
  );
}
