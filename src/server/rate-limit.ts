import "server-only";
import { config } from "./config";

/**
 * Eenvoudige teller per sleutel en tijdvak, in het geheugen van dit proces.
 * Voldoende zolang de app op één server draait; bij meerdere servers moet
 * dit naar een gedeelde opslag (bijvoorbeeld Redis).
 */
type Bucket = { count: number; resetAt: number };

const globalStore = globalThis as unknown as { __satchelRate?: Map<string, Bucket> };
const buckets = (globalStore.__satchelRate ??= new Map<string, Bucket>());

export type RateResult = { ok: true } | { ok: false; retryAfterSeconds: number };

export function rateLimit(key: string, limit: number, windowMs: number): RateResult {
  const time = Date.now();
  if (buckets.size > 50_000) {
    for (const [name, bucket] of buckets) {
      if (bucket.resetAt <= time) buckets.delete(name);
    }
  }

  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= time) {
    buckets.set(key, { count: 1, resetAt: time + windowMs });
    return { ok: true };
  }
  if (bucket.count >= limit) {
    return { ok: false, retryAfterSeconds: Math.ceil((bucket.resetAt - time) / 1000) };
  }
  bucket.count += 1;
  return { ok: true };
}

export function clearRateLimit(key: string): void {
  buckets.delete(key);
}

/**
 * IP-adres van de bezoeker. Elke proxy plakt het adres dat hij zelf zag
 * achteraan X-Forwarded-For; alles daarvoor kan de bezoeker zelf hebben
 * ingevuld. We tellen daarom vanaf rechts, zoveel stappen als er vertrouwde
 * proxy's zijn. Zonder proxy ervoor is deze header niet te vertrouwen.
 */
export function clientIp(headers: Headers, hops: number = config.trustedProxyHops): string {
  const chain = (headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  return chain[Math.max(0, chain.length - hops)] ?? headers.get("x-real-ip") ?? "onbekend";
}
