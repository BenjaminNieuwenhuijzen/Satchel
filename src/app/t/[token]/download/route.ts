import fsp from "node:fs/promises";
import { Readable } from "node:stream";
import yazl from "yazl";
import { sanitizeFileName, uniqueNames } from "@/lib/names";
import { zipHeaders } from "@/server/http";
import { authorizeDownload } from "@/server/public-access";
import { storagePath } from "@/server/storage";
import { getTransferFiles, recordDownload } from "@/server/transfers";

/** Download van alle bestanden uit een verzending als één zip-bestand. */
export async function GET(request: Request, ctx: RouteContext<"/t/[token]/download">) {
  const { token } = await ctx.params;
  const transfer = await authorizeDownload(request, token);
  if (transfer instanceof Response) return transfer;

  const files = [];
  for (const file of getTransferFiles(transfer.id)) {
    const diskPath = storagePath(file.user_id, file.id);
    const stat = await fsp.stat(diskPath).catch(() => null);
    if (stat?.isFile()) files.push({ file, diskPath });
  }
  if (files.length === 0) return new Response("Niet gevonden.", { status: 404 });

  // Zonder compressie: de meeste bestanden (pdf, afbeeldingen, video) zijn al
  // gecomprimeerd, en zo is de totale grootte vooraf bekend voor de voortgangsbalk.
  const zip = new yazl.ZipFile();
  const names = uniqueNames(files.map(({ file }) => file.name));
  files.forEach(({ diskPath }, index) => zip.addFile(diskPath, names[index], { compress: false }));
  const totalSize = await new Promise<number>((resolve) => {
    // yazl geeft de totale grootte door (of -1); de typedefinities missen dat argument.
    const done = ((size: number) => resolve(size)) as unknown as () => void;
    zip.end({ forceZip64Format: false, comment: "" }, done);
  });

  const headers = zipHeaders(`${sanitizeFileName(transfer.title)}.zip`);
  if (totalSize > 0) headers.set("Content-Length", String(totalSize));
  recordDownload(transfer.id);
  return new Response(Readable.toWeb(Readable.from(zip.outputStream)) as ReadableStream, { headers });
}
