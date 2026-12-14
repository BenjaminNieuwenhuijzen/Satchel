import "server-only";
import { clientIp, rateLimit } from "./rate-limit";
import { findByToken, isUnlocked, transferState, type TransferRow } from "./transfers";

/** Stuurt de bezoeker terug naar de pagina van de verzending, die uitlegt wat er aan de hand is. */
function backToTransfer(token: string): Response {
  return new Response(null, { status: 303, headers: { Location: `/t/${encodeURIComponent(token)}` } });
}

/**
 * Controleert of een bezoeker bestanden van een verzending mag downloaden:
 * de link bestaat, is niet verlopen of ingetrokken, en een eventueel
 * wachtwoord is ingevoerd.
 */
export async function authorizeDownload(
  request: Request,
  token: string,
): Promise<TransferRow | Response> {
  const limited = rateLimit(`download:${clientIp(request.headers)}`, 600, 10 * 60 * 1000);
  if (!limited.ok) {
    return new Response("Te veel downloads in korte tijd. Probeer het later opnieuw.", {
      status: 429,
      headers: { "Retry-After": String(limited.retryAfterSeconds) },
    });
  }

  const found = findByToken(token);
  if (!found) return new Response("Niet gevonden.", { status: 404 });
  if (transferState(found.transfer) !== "active") return backToTransfer(token);
  if (!(await isUnlocked(found.transfer))) return backToTransfer(token);
  return found.transfer;
}
