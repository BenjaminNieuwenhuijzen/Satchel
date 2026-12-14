import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/constants";

/**
 * Snelle eerste controle: zonder sessiecookie hoeft de app niet te renderen.
 * Of de sessie echt geldig is, controleert de servercode bij elke gegevensvraag.
 *
 * De matcher is bewust beperkt tot pagina's. Voor routes die de proxy passeert
 * buffert Next.js de request-body in het geheugen, wat uploads zou afkappen.
 */
export function proxy(request: NextRequest) {
  if (!request.cookies.has(SESSION_COOKIE)) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/files/:path*", "/transfers/:path*", "/settings/:path*"],
};
