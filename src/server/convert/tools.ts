import "server-only";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { run } from "./exec";

/** Externe programma's waar conversieroutes van afhankelijk kunnen zijn. */
export type Tool = "libreoffice" | "pandoc" | "ffmpeg" | "poppler";

const BINARIES: Record<Tool, string[]> = {
  libreoffice: ["soffice"],
  pandoc: ["pandoc"],
  ffmpeg: ["ffmpeg"],
  poppler: ["pdftoppm", "pdftotext"],
};

function onPath(bin: string): boolean {
  const dirs = (process.env.PATH ?? "").split(path.delimiter).filter(Boolean);
  return dirs.some((dir) => {
    try {
      fs.accessSync(path.join(dir, bin), fs.constants.X_OK);
      return true;
    } catch {
      return false;
    }
  });
}

/**
 * Pandoc draait altijd met --sandbox, zodat een document geen bestanden van de
 * server kan insluiten. Builds zonder ingebakken databestanden (zoals het
 * Debian-pakket) kunnen in die modus geen DOCX/ODT/EPUB schrijven; dat testen
 * we hier één keer, en zulke routes worden dan niet aangeboden.
 */
async function pandocWritesBinaryInSandbox(): Promise<boolean> {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), "satchel-probe-"));
  try {
    await fsp.writeFile(path.join(dir, "probe.md"), "probe\n");
    await run("pandoc", ["--sandbox", "-f", "commonmark", "-t", "docx", "-o", "probe.docx", "probe.md"], {
      cwd: dir,
      timeoutMs: 20_000,
    });
    return true;
  } catch {
    return false;
  } finally {
    await fsp.rm(dir, { recursive: true, force: true });
  }
}

export type Capabilities = {
  tools: ReadonlySet<Tool>;
  /** Pandoc kan binaire formaten (DOCX, ODT, EPUB) schrijven binnen de sandbox. */
  pandocBinary: boolean;
};

async function detect(): Promise<Capabilities> {
  const tools = new Set<Tool>();
  for (const [tool, bins] of Object.entries(BINARIES) as [Tool, string[]][]) {
    if (bins.every(onPath)) tools.add(tool);
  }
  const pandocBinary = tools.has("pandoc") ? await pandocWritesBinaryInSandbox() : false;

  const missing = (Object.keys(BINARIES) as Tool[]).filter((tool) => !tools.has(tool));
  if (missing.length > 0) {
    console.warn(`[satchel] Niet gevonden: ${missing.join(", ")}. Conversies die hiervan afhangen zijn uitgeschakeld.`);
  }
  if (tools.has("pandoc") && !pandocBinary) {
    console.warn(
      "[satchel] Deze pandoc-build kan in de sandbox geen DOCX/ODT/EPUB schrijven; installeer de officiële pandoc-release om die conversies in te schakelen.",
    );
  }
  return { tools, pandocBinary };
}

const globalStore = globalThis as unknown as { __satchelCaps?: Promise<Capabilities> };

/** Stelt één keer per proces vast welke conversieprogramma's bruikbaar zijn. */
export function capabilities(): Promise<Capabilities> {
  return (globalStore.__satchelCaps ??= detect());
}
