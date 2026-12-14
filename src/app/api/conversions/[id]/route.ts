import { dismissConversions } from "@/server/convert/queue";
import { authenticate, errorResponse, json } from "@/server/http";

/** Haalt een afgeronde of mislukte conversie uit het overzicht. */
export async function DELETE(request: Request, ctx: RouteContext<"/api/conversions/[id]">) {
  const user = await authenticate(request);
  if (user instanceof Response) return user;

  const { id } = await ctx.params;
  return dismissConversions(user.id, id) > 0
    ? json({ ok: true })
    : errorResponse("Conversie niet gevonden.", 404);
}
