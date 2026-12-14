"use server";

import { redirect } from "next/navigation";
import type { FormState } from "@/lib/form-state";
import { hashPassword, verifyPassword } from "@/server/auth/password";
import { destroyOtherSessions, destroySession, requireUser } from "@/server/auth/session";
import { db } from "@/server/db";
import { rateLimit } from "@/server/rate-limit";
import { removeUserStorage } from "@/server/storage";
import { nameSchema, newPasswordSchema, text } from "@/server/validation";

const MINUTE = 60 * 1000;

function passwordHashOf(userId: string): string {
  const row = db().prepare("SELECT password_hash FROM users WHERE id = ?").get(userId) as {
    password_hash: string;
  };
  return row.password_hash;
}

export async function updateProfileAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireUser();
  const values = { name: text(formData, "name") };
  const parsed = nameSchema.safeParse(values.name);
  if (!parsed.success) return { fieldErrors: { name: parsed.error.issues[0].message }, values };

  db().prepare("UPDATE users SET name = ? WHERE id = ?").run(parsed.data, user.id);
  return { success: "Je naam is bijgewerkt.", values: { name: parsed.data } };
}

export async function changePasswordAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireUser();
  if (!rateLimit(`password:${user.id}`, 10, 15 * MINUTE).ok) {
    return { error: "Te veel pogingen. Probeer het over een kwartier opnieuw." };
  }

  if (!(await verifyPassword(text(formData, "current"), passwordHashOf(user.id)))) {
    return { fieldErrors: { current: "Dit is niet je huidige wachtwoord." } };
  }
  const parsed = newPasswordSchema.safeParse(text(formData, "password"));
  if (!parsed.success) return { fieldErrors: { password: parsed.error.issues[0].message } };

  db()
    .prepare("UPDATE users SET password_hash = ? WHERE id = ?")
    .run(await hashPassword(parsed.data), user.id);
  // Wie het oude wachtwoord kende, mag niet ingelogd blijven op andere apparaten.
  await destroyOtherSessions(user.id);
  return { success: "Je wachtwoord is gewijzigd. Andere apparaten zijn uitgelogd." };
}

export async function deleteAccountAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireUser();
  if (!rateLimit(`password:${user.id}`, 10, 15 * MINUTE).ok) {
    return { error: "Te veel pogingen. Probeer het over een kwartier opnieuw." };
  }
  if (!(await verifyPassword(text(formData, "password"), passwordHashOf(user.id)))) {
    return { fieldErrors: { password: "Dit wachtwoord klopt niet." } };
  }

  // De database ruimt bestanden, conversies, verzendingen en sessies mee op.
  db().prepare("DELETE FROM users WHERE id = ?").run(user.id);
  await removeUserStorage(user.id);
  await destroySession();
  redirect("/");
}
