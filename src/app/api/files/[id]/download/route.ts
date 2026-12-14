import { getFile } from "@/server/files";
import { authenticate, errorResponse, serveFile } from "@/server/http";
import { storagePath } from "@/server/storage";

export async function GET(request: Request, ctx: RouteContext<"/api/files/[id]/download">) {
  const user = await authenticate(request);
  if (user instanceof Response) return user;

  const { id } = await ctx.params;
  const file = getFile(user.id, id);
  if (!file) return errorResponse("Bestand niet gevonden.", 404);

  const { response } = await serveFile(request, storagePath(file.user_id, file.id), file);
  return response;
}
