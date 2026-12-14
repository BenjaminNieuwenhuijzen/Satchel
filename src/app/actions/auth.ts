"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/lib/form-state";
import { hashPassword, verifyAgainstDummy, verifyPassword } from "@/server/auth/password";
import { createSession, destroySession } from "@/server/auth/session";
import { config } from "@/server/config";
import { db, now } from "@/server/db";
import { newId } from "@/server/ids";
import { clearRateLimit, clientIp, rateLimit } from "@/server/rate-limit";
import {
  emailSchema,
  fieldErrors,
  nameSchema,
  newPasswordSchema,
  text,
} from "@/server/validation";

const MINUTE = 60 * 1000;

const RegisterSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: newPasswordSchema,
});

export async function registerAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const values = { name: text(formData, "name"), email: text(formData, "email") };
  if (!config.registrationOpen) {
    return { error: "Registreren is op dit moment niet mogelijk.", values };
  }

  const ip = clientIp(await headers());
  if (!rateLimit(`register:${ip}`, 10, 60 * MINUTE).ok) {
    return { error: "Te veel pogingen. Probeer het over een uur opnieuw.", values };
  }

  const parsed = RegisterSchema.safeParse({ ...values, password: text(formData, "password") });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values };
  const { name, email, password } = parsed.data;

  const exists = db().prepare("SELECT 1 FROM users WHERE email = ?").get(email);
  if (exists) {
    return { fieldErrors: { email: "Er bestaat al een account met dit e-mailadres." }, values };
  }

  const id = newId();
  const passwordHash = await hashPassword(password);
  try {
    db()
      .prepare("INSERT INTO users (id, email, name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)")
      .run(id, email, name, passwordHash, now());
  } catch (error) {
    // Twee gelijktijdige registraties met hetzelfde adres: de database weigert de tweede.
    if ((error as { code?: string }).code === "SQLITE_CONSTRAINT_UNIQUE") {
      return { fieldErrors: { email: "Er bestaat al een account met dit e-mailadres." }, values };
    }
    throw error;
  }

  await createSession(id);
  redirect("/files");
}

export async function loginAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const email = text(formData, "email").trim().toLowerCase();
  const password = text(formData, "password");
  const values = { email };
  if (!email || !password) return { error: "Vul je e-mailadres en wachtwoord in.", values };

  const ip = clientIp(await headers());
  const accountKey = `login:account:${email}`;
  const tooMany = { error: "Te veel inlogpogingen. Probeer het over een kwartier opnieuw.", values };
  if (!rateLimit(`login:ip:${ip}`, 50, 15 * MINUTE).ok) return tooMany;
  if (!rateLimit(accountKey, 10, 15 * MINUTE).ok) return tooMany;

  const user = db()
    .prepare("SELECT id, password_hash FROM users WHERE email = ?")
    .get(email) as { id: string; password_hash: string } | undefined;
  const valid = user
    ? await verifyPassword(password, user.password_hash)
    : await verifyAgainstDummy(password);
  if (!user || !valid) return { error: "Onjuist e-mailadres of wachtwoord.", values };

  clearRateLimit(accountKey);
  await createSession(user.id);
  redirect("/files");
}

export async function logoutAction(): Promise<void> {
  await destroySession();
  redirect("/");
}
