/** Hulpfuncties voor bestandsnamen; zonder Node-afhankelijkheden zodat ze overal werken. */

const MAX_NAME_LENGTH = 180;

/**
 * Maakt van een door de gebruiker opgegeven naam een veilige weergavenaam:
 * geen padonderdelen, geen stuurtekens, begrensde lengte. De naam wordt nooit
 * als pad op schijf gebruikt, maar komt wel in downloads en zip-bestanden.
 */
export function sanitizeFileName(raw: string): string {
  let name = raw.normalize("NFC");
  // Alleen het laatste padonderdeel telt (ook bij Windows-paden).
  name = name.split(/[\\/]/).pop() ?? "";
  name = name.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "").trim();
  name = name.replace(/^\.+/, "").replace(/[. ]+$/, "");
  if (!name) return "bestand";
  if (name.length > MAX_NAME_LENGTH) {
    const ext = rawExtension(name);
    const stem = ext ? name.slice(0, -(ext.length + 1)) : name;
    const room = MAX_NAME_LENGTH - (ext ? ext.length + 1 : 0);
    name = stem.slice(0, room) + (ext ? `.${ext}` : "");
  }
  return name;
}

function rawExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  if (dot <= 0 || dot === name.length - 1) return "";
  const ext = name.slice(dot + 1);
  return /^[A-Za-z0-9]{1,10}$/.test(ext) ? ext : "";
}

/** Extensie in kleine letters, zonder punt; leeg als er geen bruikbare is. */
export function extensionOf(name: string): string {
  return rawExtension(name).toLowerCase();
}

/** Bestandsnaam zonder extensie. */
export function stemOf(name: string): string {
  const ext = rawExtension(name);
  return ext ? name.slice(0, -(ext.length + 1)) : name;
}

/** Waarde voor de Content-Disposition-header, ook voor namen met niet-ASCII-tekens. */
export function contentDisposition(name: string): string {
  const fallback = name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  const encoded = encodeURIComponent(name).replace(/['()*]/g, (char) =>
    `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

/** Zorgt dat namen binnen één zip-bestand uniek zijn: "a.pdf", "a (2).pdf", … */
export function uniqueNames(names: string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((name) => {
    const key = name.toLowerCase();
    const count = (seen.get(key) ?? 0) + 1;
    seen.set(key, count);
    if (count === 1) return name;
    const ext = rawExtension(name);
    const candidate = ext ? `${stemOf(name)} (${count}).${ext}` : `${name} (${count})`;
    seen.set(candidate.toLowerCase(), 1);
    return candidate;
  });
}
