"use client";

import { useActionState, useState } from "react";
import { createTransferAction } from "@/app/actions/transfers";
import { FileBadge } from "@/components/file-badge";
import { SubmitButton } from "@/components/submit-button";
import { Alert, Card, Field, INPUT_CLASS } from "@/components/ui";
import { cx } from "@/lib/cx";
import { EMPTY_FORM } from "@/lib/form-state";
import { formatBytes, pluralize } from "@/lib/format";

type FileOption = { id: string; name: string; ext: string; size: number };

type Props = {
  files: FileOption[];
  preselected: string[];
  expiryChoices: number[];
  mailConfigured: boolean;
};

export function TransferForm({ files, preselected, expiryChoices, mailConfigured }: Props) {
  const [state, action] = useActionState(createTransferAction, EMPTY_FORM);

  // Gecontroleerde velden: een formulier met een serveractie wordt na afloop
  // leeggemaakt, en na een foutmelding moet de invoer blijven staan.
  const [selected, setSelected] = useState<ReadonlySet<string>>(
    () => new Set(preselected.filter((id) => files.some((file) => file.id === id))),
  );
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [recipients, setRecipients] = useState("");
  const [days, setDays] = useState(String(expiryChoices.includes(7) ? 7 : expiryChoices[expiryChoices.length - 1]));
  const [password, setPassword] = useState("");

  const errors = state.fieldErrors ?? {};
  const chosen = files.filter((file) => selected.has(file.id));
  const totalSize = chosen.reduce((sum, file) => sum + file.size, 0);

  const toggle = (id: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };

  return (
    <form action={action} className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
      <Card className="overflow-hidden">
        <div className="flex items-baseline justify-between border-b border-line px-5 py-3.5">
          <h2 className="text-sm font-medium text-ink">Bestanden</h2>
          <p className="text-[13px] text-muted" aria-live="polite">
            {chosen.length === 0
              ? "Niets gekozen"
              : `${pluralize(chosen.length, "bestand", "bestanden")} · ${formatBytes(totalSize)}`}
          </p>
        </div>
        {errors.files && (
          <div className="px-5 pt-4">
            <Alert>{errors.files}</Alert>
          </div>
        )}
        <ul className="max-h-[28rem] overflow-y-auto">
          {files.map((file) => (
            <li key={file.id} className="border-b border-line last:border-b-0">
              <label
                className={cx(
                  "flex items-center gap-3 px-5 py-3 transition-colors hover:bg-paper/70",
                  selected.has(file.id) && "bg-accent-soft/40",
                )}
              >
                <input
                  type="checkbox"
                  name="files"
                  value={file.id}
                  checked={selected.has(file.id)}
                  onChange={() => toggle(file.id)}
                  className="size-4 accent-accent"
                />
                <FileBadge ext={file.ext} size="sm" />
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{file.name}</span>
                <span className="shrink-0 text-[13px] tabular-nums text-muted">{formatBytes(file.size)}</span>
              </label>
            </li>
          ))}
        </ul>
      </Card>

      <Card className="space-y-5 p-5">
        {state.error && <Alert>{state.error}</Alert>}
        <Field
          label="Titel"
          name="title"
          optional
          maxLength={120}
          placeholder="Bijvoorbeeld: Offerte voorjaar"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          error={errors.title}
        />
        <Field label="Bericht" name="message" optional error={errors.message}>
          <textarea
            id="message"
            name="message"
            rows={3}
            maxLength={2000}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            aria-invalid={errors.message ? true : undefined}
            className={cx(INPUT_CLASS, "resize-y py-2.5")}
          />
        </Field>
        <Field
          label="Ontvangers"
          name="recipients"
          optional
          error={errors.recipients}
          hint={
            mailConfigured
              ? "E-mailadressen, gescheiden door komma's. Laat leeg om alleen een link te maken."
              : "Op deze server is nog geen e-mail ingesteld: berichten worden bewaard maar niet bezorgd. Deel de link zelf."
          }
        >
          <textarea
            id="recipients"
            name="recipients"
            rows={2}
            placeholder="naam@voorbeeld.nl, collega@voorbeeld.nl"
            value={recipients}
            onChange={(event) => setRecipients(event.target.value)}
            aria-invalid={errors.recipients ? true : undefined}
            aria-describedby={errors.recipients ? "recipients-error" : "recipients-hint"}
            className={cx(INPUT_CLASS, "resize-y py-2.5")}
          />
        </Field>
        <Field label="Geldig" name="days" error={errors.days}>
          <select
            id="days"
            name="days"
            value={days}
            onChange={(event) => setDays(event.target.value)}
            className={cx(INPUT_CLASS, "h-11")}
          >
            {expiryChoices.map((choice) => (
              <option key={choice} value={choice}>
                {pluralize(choice, "dag", "dagen")}
              </option>
            ))}
          </select>
        </Field>
        <Field
          label="Wachtwoord"
          name="password"
          type="password"
          optional
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={errors.password}
          hint="Ontvangers moeten dit invoeren voordat ze kunnen downloaden. Geef het apart door."
        />
        <SubmitButton variant="accent" size="lg" className="w-full" disabled={chosen.length === 0}>
          Verzending aanmaken
        </SubmitButton>
      </Card>
    </form>
  );
}
