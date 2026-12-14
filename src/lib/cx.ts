/** Voegt class-namen samen en slaat lege waarden over. */
export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}
