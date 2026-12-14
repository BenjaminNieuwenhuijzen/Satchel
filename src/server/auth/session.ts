import "server-only";
import { cache } from "react";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE } from "@/lib/constants";
import { config } from "../config";
import { db, now } from "../db";
import { newToken, sha256 } from "../ids";

const SESSION_DAYS = 30;
const SESSION_MS = SESSION_DAYS * 24 * 60 * 60 * 1000;

export type CurrentUser = {
  id: string;
  email: string;
  name: string;
  plan: string;
};

export async function createSession(userId: string): Promise<void> {
  const token = newToken();
  const time = now();
  db()
    .prepare(
      "INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
    )
    .run(sha256(token), userId, time, time + SESSION_MS);
  db().prepare("DELETE FROM sessions WHERE expires_at < ?").run(time);

  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.secureCookies,
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) db().prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha256(token));
  store.delete(SESSION_COOKIE);
}

/** Beëindigt alle sessies van een gebruiker, behalve eventueel de huidige. */
export async function destroyOtherSessions(userId: string): Promise<void> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  db()
    .prepare("DELETE FROM sessions WHERE user_id = ? AND token_hash != ?")
    .run(userId, token ? sha256(token) : "");
}

/**
 * De ingelogde gebruiker, of null. Leest de sessiecookie en is daardoor altijd
 * afhankelijk van het verzoek; binnen één verzoek wordt het resultaat hergebruikt.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  // De sessie hangt af van de database en de klok. Next.js mag dit daarom
  // nooit vooraf renderen, ook niet bij het vooruit ophalen van een pagina.
  await io();
  const row = db()
    .prepare(
      `SELECT u.id, u.email, u.name, u.plan
         FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ? AND s.expires_at > ?`,
    )
    .get(sha256(token), now()) as CurrentUser | undefined;
  return row ?? null;
});

/** Voor pagina's: stuurt door naar de inlogpagina als er geen geldige sessie is. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}
