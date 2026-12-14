import { serveFile } from "@/server/http";
import { authorizeDownload } from "@/server/public-access";
import { storagePath } from "@/server/storage";
import { getTransferFiles, recordDownload } from "@/server/transfers";

/** Download van één bestand uit een verzending. */
export async function GET(request: Request, ctx: RouteContext<"/t/[token]/download/[fileId]">) {
  const { token, fileId } = await ctx.params;
  const transfer = await authorizeDownload(request, token);
  if (transfer instanceof Response) return transfer;

  // Alleen bestanden die bij deze verzending horen zijn via deze link bereikbaar.
  const file = getTransferFiles(transfer.id).find((candidate) => candidate.id === fileId);
  if (!file) return new Response("Niet gevonden.", { status: 404 });

  const served = await serveFile(request, storagePath(file.user_id, file.id), file);
  if (served.response.ok && served.fromStart) recordDownload(transfer.id);
  return served.response;
}
