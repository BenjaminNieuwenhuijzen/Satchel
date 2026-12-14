import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";
import { formatBytes } from "@/lib/format";
import { planFor } from "@/lib/plans";
import { capabilities } from "@/server/convert/tools";
import { adoptFile, deleteFile, storageUsed } from "@/server/files";
import { authenticate, errorResponse, json } from "@/server/http";
import { filesOverview, toFileItem } from "@/server/overview";
import { rateLimit } from "@/server/rate-limit";
import { makeTmpDir } from "@/server/storage";

export async function GET(request: Request) {
  const user = await authenticate(request);
  if (user instanceof Response) return user;
  return json(await filesOverview(user));
}

class TooLargeError extends Error {}

/**
 * Upload van één bestand. De browser stuurt de inhoud als kale request-body
 * (geen formulier), zodat die rechtstreeks naar schijf kan worden geschreven
 * zonder het hele bestand in het geheugen te laden.
 */
export async function POST(request: Request) {
  const user = await authenticate(request);
  if (user instanceof Response) return user;

  const limited = rateLimit(`upload:${user.id}`, 600, 60 * 60 * 1000);
  if (!limited.ok) return errorResponse("Te veel uploads in korte tijd. Probeer het later opnieuw.", 429);

  let name: string;
  try {
    name = decodeURIComponent(request.headers.get("x-file-name") ?? "");
  } catch {
    return errorResponse("Ongeldige bestandsnaam.", 400);
  }
  if (!name.trim()) return errorResponse("Bestandsnaam ontbreekt.", 400);
  if (!request.body) return errorResponse("Het bestand is leeg.", 400);

  const plan = planFor(user.plan);
  const room = plan.storageBytes - storageUsed(user.id);
  const limit = Math.min(plan.maxFileBytes, room);
  const tooLarge = () =>
    room < plan.maxFileBytes
      ? errorResponse("Je opslag is vol. Verwijder bestanden om ruimte te maken.", 413)
      : errorResponse(`Dit bestand is te groot (maximaal ${formatBytes(plan.maxFileBytes)}).`, 413);

  const declared = Number(request.headers.get("content-length"));
  if (room <= 0 || (Number.isFinite(declared) && declared > limit)) return tooLarge();

  const dir = await makeTmpDir("upload");
  const tmpPath = path.join(dir, "file");
  try {
    let size = 0;
    const counter = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        size += chunk.length;
        callback(size > limit ? new TooLargeError() : null, chunk);
      },
    });
    try {
      await pipeline(
        Readable.fromWeb(request.body as unknown as NodeReadableStream<Uint8Array>),
        counter,
        fs.createWriteStream(tmpPath),
      );
    } catch (error) {
      if (error instanceof TooLargeError) return tooLarge();
      return errorResponse("De upload is onderbroken.", 400);
    }
    if (size === 0) return errorResponse("Het bestand is leeg.", 400);

    const file = await adoptFile({ userId: user.id, name, size, tmpPath, origin: "upload" });
    // Gelijktijdige uploads kunnen samen over de limiet gaan; controleer achteraf.
    if (storageUsed(user.id) > plan.storageBytes) {
      await deleteFile(user.id, file.id);
      return tooLarge();
    }
    return json({ file: toFileItem(file, await capabilities()) }, 201);
  } finally {
    await fsp.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
