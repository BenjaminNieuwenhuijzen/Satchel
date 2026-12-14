"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/lib/form-state";
import { pluralize } from "@/lib/format";
import {
  EXPIRY_CHOICES,
  MAX_FILES_PER_TRANSFER,
  MAX_RECIPIENTS_PER_TRANSFER,
  planFor,
} from "@/lib/plans";
import { requireUser } from "@/server/auth/session";
import { getFiles } from "@/server/files";
import { requestOrigin } from "@/server/http";
import { sendTransferMail } from "@/server/mail";
import { clientIp, rateLimit } from "@/server/rate-limit";
import {
  createTransfer,
  deleteTransfer,
  findByToken,
  getRecipients,
  markRecipient,
  recipientsLastDay,
  revokeTransfer,
  shareUrl,
  transferState,
  unlock,
} from "@/server/transfers";
import { emailSchema, text } from "@/server/validation";

const MINUTE = 60 * 1000;

/** Splitst een vrij tekstveld met adressen op komma's, puntkomma's en witruimte. */
function splitRecipients(raw: string): string[] {
  return [...new Set(raw.split(/[\s,;]+/).map((part) => part.trim().toLowerCase()).filter(Boolean))];
}

const DetailsSchema = z.object({
  title: z.string().trim().max(120, "Gebruik maximaal 120 tekens."),
  message: z.string().trim().max(2000, "Gebruik maximaal 2000 tekens."),
  password: z
    .string()
    .max(200, "Gebruik maximaal 200 tekens.")
    .refine((value) => value === "" || value.length >= 6, "Gebruik minimaal 6 tekens."),
});

export async function createTransferAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireUser();
  const plan = planFor(user.plan);

  const fileIds = formData.getAll("files").filter((value): value is string => typeof value === "string");
  const values = {
    title: text(formData, "title"),
    message: text(formData, "message"),
    recipients: text(formData, "recipients"),
    days: text(formData, "days"),
    files: fileIds.join(","),
  };
  const errors: Record<string, string> = {};

  const details = DetailsSchema.safeParse({ ...values, password: text(formData, "password") });
  if (!details.success) {
    for (const issue of details.error.issues) errors[String(issue.path[0])] ??= issue.message;
  }

  const files = getFiles(user.id, fileIds);
  if (files.length === 0) {
    errors.files = "Kies minstens één bestand.";
  } else if (files.length > MAX_FILES_PER_TRANSFER) {
    errors.files = `Kies maximaal ${MAX_FILES_PER_TRANSFER} bestanden per verzending.`;
  }

  const days = Number(values.days);
  if (!EXPIRY_CHOICES.some((choice) => choice === days) || days > plan.maxTransferDays) {
    errors.days = "Kies een geldige termijn.";
  }

  const recipients = splitRecipients(values.recipients);
  const invalid = recipients.filter((email) => !emailSchema.safeParse(email).success);
  if (invalid.length > 0) {
    errors.recipients = `Geen geldig e-mailadres: ${invalid.slice(0, 3).join(", ")}`;
  } else if (recipients.length > MAX_RECIPIENTS_PER_TRANSFER) {
    errors.recipients = `Maximaal ${MAX_RECIPIENTS_PER_TRANSFER} ontvangers per verzending.`;
  } else if (
    recipients.length > 0 &&
    recipientsLastDay(user.id) + recipients.length > plan.recipientsPerDay
  ) {
    errors.recipients = `Je kunt per dag naar maximaal ${plan.recipientsPerDay} adressen mailen. Deel de link zelf of probeer het morgen opnieuw.`;
  }

  if (Object.keys(errors).length > 0 || !details.success) return { fieldErrors: errors, values };

  const title =
    details.data.title ||
    (files.length === 1 ? files[0].name : pluralize(files.length, "bestand", "bestanden"));
  const transfer = await createTransfer({
    userId: user.id,
    title,
    message: details.data.message || null,
    password: details.data.password || null,
    days,
    files,
    recipients,
  });

  if (recipients.length > 0) {
    const url = shareUrl(transfer.token, requestOrigin(await headers()));
    await Promise.all(
      getRecipients(transfer.id).map(async (recipient) => {
        const result = await sendTransferMail({
          to: recipient.email,
          senderName: user.name,
          senderEmail: user.email,
          title,
          message: transfer.message,
          files: files.map((file) => ({ name: file.name, size: file.size })),
          url,
          expiresAt: transfer.expires_at,
          hasPassword: transfer.password_hash !== null,
        });
        markRecipient(recipient.id, result.status, result.status === "failed" ? result.error : null);
      }),
    );
  }

  redirect(`/transfers/${transfer.id}?nieuw=1`);
}

export async function revokeTransferAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const id = text(formData, "id");
  revokeTransfer(user.id, id);
  redirect(`/transfers/${id}`);
}

export async function deleteTransferAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  deleteTransfer(user.id, text(formData, "id"));
  redirect("/transfers");
}

/** Publieke actie: ontgrendelt een verzending met wachtwoord voor deze bezoeker. */
export async function unlockTransferAction(
  token: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const found = findByToken(token);
  if (!found || transferState(found.transfer) !== "active") {
    return { error: "Deze verzending is niet meer beschikbaar." };
  }

  // Rem op raden: per bezoeker én per verzending, zodat wisselen van adres niet helpt.
  const ip = clientIp(await headers());
  const visitor = rateLimit(`unlock:${found.transfer.id}:${ip}`, 10, 10 * MINUTE);
  const overall = rateLimit(`unlock:${found.transfer.id}`, 100, 10 * MINUTE);
  if (!visitor.ok || !overall.ok) {
    return { error: "Te veel pogingen. Probeer het over tien minuten opnieuw." };
  }

  if (!(await unlock(found.transfer, text(formData, "password")))) {
    return { error: "Dit wachtwoord klopt niet." };
  }
  redirect(`/t/${found.transfer.token}`);
}
