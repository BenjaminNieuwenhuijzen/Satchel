import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/** Korte, niet te raden id voor rijen in de database. */
export function newId(): string {
  return randomBytes(12).toString("base64url");
}

/** Geheim token voor sessies en deellinks (192 bits). */
export function newToken(): string {
  return randomBytes(24).toString("base64url");
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
