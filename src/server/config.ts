import "server-only";
import path from "node:path";

function intFromEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number.parseInt(raw, 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

const appUrl = process.env.APP_URL?.replace(/\/+$/, "") || null;

export const config = {
  /** Map met de database, opgeslagen bestanden en tijdelijke werkmappen. */
  dataDir: path.resolve(/* turbopackIgnore: true */ process.env.DATA_DIR || "./data"),
  /** Publieke basis-URL, gebruikt voor links in e-mails. */
  appUrl,
  /**
   * Cookies alleen over HTTPS versturen. In productie standaard aan; zet
   * APP_URL op een http://-adres om dat bewust uit te schakelen.
   */
  secureCookies: appUrl
    ? appUrl.startsWith("https://")
    : process.env.NODE_ENV === "production",
  smtpUrl: process.env.SMTP_URL || null,
  mailFrom: process.env.MAIL_FROM || "Satchel <no-reply@localhost>",
  /** Aantal conversies dat tegelijk mag draaien. */
  convertConcurrency: intFromEnv("CONVERT_CONCURRENCY", 2),
  /**
   * Aantal reverse proxy's tussen internet en deze server. Bepaalt welk adres
   * uit X-Forwarded-For als dat van de bezoeker telt (zie rate-limit.ts).
   */
  trustedProxyHops: intFromEnv("TRUSTED_PROXY_HOPS", 1),
  /** Zet op "0" om nieuwe registraties te blokkeren. */
  registrationOpen: process.env.REGISTRATION_OPEN !== "0",
} as const;
