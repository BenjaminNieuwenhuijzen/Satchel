import { deleteFile } from "@/server/files";
import { authenticate, errorResponse, json } from "@/server/http";

export async function DELETE(request: Request, ctx: RouteContext<"/api/files/[id]">) {
  const user = await authenticate(request);
  if (user instanceof Response) return user;

  const { id } = await ctx.params;
  const deleted = await deleteFile(user.id, id);
  return deleted ? json({ ok: true }) : errorResponse("Bestand niet gevonden.", 404);
}
