import "server-only";
import fs from "node:fs";
import fsp from "node:fs/promises";
import { Readable } from "node:stream";
import { mimeOf } from "@/lib/formats";
import { contentDisposition } from "@/lib/names";
import { getCurrentUser, type CurrentUser } from "./auth/session";

export function json(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function errorResponse(message: string, status: number): Response {
  return json({ error: message }, status);
}

/**
 * Weert verzoeken die vanaf een andere website zijn gestart (CSRF). Browsers
 * sturen bij elk wijzigend verzoek mee waar het vandaan komt; ontbreekt die
 * informatie, dan is het geen browser en beschermt SameSite=Lax de cookie al.
 */
export function isSameOrigin(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site) return site === "same-origin" || site === "none";

  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/**
 * Stelt de gebruiker vast voor een API-verzoek. Geeft een foutantwoord terug
 * als er niemand is ingelogd of als een wijzigend verzoek van elders komt.
 */
export async function authenticate(request: Request): Promise<CurrentUser | Response> {
  if (request.method !== "GET" && request.method !== "HEAD" && !isSameOrigin(request)) {
    return errorResponse("Verzoek geweigerd.", 403);
  }
  const user = await getCurrentUser();
  return user ?? errorResponse("Je bent niet ingelogd.", 401);
}

/** Het adres waarop de bezoeker de app benadert, afgeleid uit het verzoek. */
export function requestOrigin(headers: Headers): string | null {
  const host = headers.get("x-forwarded-host") ?? headers.get("host");
  if (!host) return null;
  const proto = headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || "http";
  return `${proto}://${host}`;
}

/** Typen die een browser als pagina of script zou kunnen uitvoeren. */
const ACTIVE_CONTENT = new Set(["html", "svg", "xml"]);

function downloadHeaders(name: string, ext: string): Headers {
  return new Headers({
    "Content-Type": ACTIVE_CONTENT.has(ext) ? "application/octet-stream" : mimeOf(ext),
    "Content-Disposition": contentDisposition(name),
    "Cache-Control": "private, no-store",
    // Geüploade inhoud wordt nooit als pagina van deze site weergegeven.
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "X-Content-Type-Options": "nosniff",
    "Accept-Ranges": "bytes",
  });
}

type Range = { start: number; end: number };

function parseRange(header: string | null, size: number): Range | "invalid" | null {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match || (match[1] === "" && match[2] === "")) return "invalid";

  let start: number;
  let end: number;
  if (match[1] === "") {
    // "bytes=-500": de laatste 500 bytes.
    start = Math.max(0, size - Number(match[2]));
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] === "" ? size - 1 : Math.min(Number(match[2]), size - 1);
  }
  return start > end || start >= size ? "invalid" : { start, end };
}

export type ServedFile = {
  response: Response;
  /** Of het antwoord bij het begin van het bestand start (telt als nieuwe download). */
  fromStart: boolean;
};

/** Stuurt een opgeslagen bestand als download, met ondersteuning voor hervatten. */
export async function serveFile(
  request: Request,
  diskPath: string,
  file: { name: string; ext: string },
): Promise<ServedFile> {
  const stat = await fsp.stat(diskPath).catch(() => null);
  if (!stat?.isFile()) {
    return { response: errorResponse("Bestand niet gevonden.", 404), fromStart: false };
  }

  const headers = downloadHeaders(file.name, file.ext);
  const range = parseRange(request.headers.get("range"), stat.size);
  if (range === "invalid") {
    headers.set("Content-Range", `bytes */${stat.size}`);
    return { response: new Response(null, { status: 416, headers }), fromStart: false };
  }

  const start = range?.start ?? 0;
  const end = range?.end ?? stat.size - 1;
  headers.set("Content-Length", String(stat.size === 0 ? 0 : end - start + 1));
  if (range) headers.set("Content-Range", `bytes ${start}-${end}/${stat.size}`);

  const body =
    request.method === "HEAD" || stat.size === 0
      ? null
      : (Readable.toWeb(fs.createReadStream(diskPath, { start, end })) as ReadableStream);
  return {
    response: new Response(body, { status: range ? 206 : 200, headers }),
    fromStart: start === 0,
  };
}

export function zipHeaders(name: string): Headers {
  const headers = downloadHeaders(name, "zip");
  headers.delete("Accept-Ranges");
  return headers;
}
