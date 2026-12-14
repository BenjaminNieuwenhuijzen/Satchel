import "server-only";
import fsp from "node:fs/promises";
import path from "node:path";
import { ConvertError, run } from "../exec";
import type { ConvertContext, ConvertResult } from "../types";
import { convertOffice } from "./office";

const TIMEOUT_MS = 2 * 60 * 1000;

const READERS: Record<string, string> = {
  md: "commonmark_x",
  html: "html",
  rst: "rst",
  docx: "docx",
  odt: "odt",
  epub: "epub",
};

const WRITERS: Record<string, string> = {
  md: "gfm",
  html: "html5",
  rst: "rst",
  txt: "plain",
  docx: "docx",
  odt: "odt",
  epub: "epub3",
};

/** Formaten die pandoc als compleet, zelfstandig document moet opleveren. */
const STANDALONE = new Set(["html"]);

async function pandoc(ctx: ConvertContext, target: string): Promise<string> {
  const reader = READERS[ctx.inputExt];
  const writer = WRITERS[target];
  if (!reader || !writer) {
    throw new ConvertError(`Pandoc kan niet omzetten van ${ctx.inputExt} naar ${target}.`);
  }

  const out = path.join(ctx.workDir, `pandoc-output.${target}`);
  const args = [
    // Zonder sandbox kan een document bestanden van de server insluiten
    // (bijvoorbeeld via een include of een afbeeldingspad) of URL's ophalen.
    "--sandbox",
    "--from",
    reader,
    "--to",
    writer,
    "--wrap=none",
  ];
  if (STANDALONE.has(target)) {
    // Afbeeldingen uit het brondocument als data-URI opnemen, zodat het
    // resultaat één los bestand blijft.
    args.push("--standalone", "--embed-resources", "--metadata", `pagetitle=${ctx.title}`);
  }
  if (target === "epub") {
    // Een e-book heeft een titel nodig. Waarden uit een metadata-bestand zijn
    // een terugvaloptie: een titel in het document zelf gaat voor.
    const meta = path.join(ctx.workDir, "pandoc-meta.yaml");
    await fsp.writeFile(meta, `title: ${JSON.stringify(ctx.title)}\n`);
    args.push("--metadata-file", meta);
  }
  args.push("--output", out, ctx.input);

  await run("pandoc", args, { cwd: ctx.workDir, timeoutMs: TIMEOUT_MS });
  return out;
}

export async function convertMarkup(ctx: ConvertContext): Promise<ConvertResult> {
  return { path: await pandoc(ctx, ctx.target), ext: ctx.target };
}

/** Opmaaktaal naar pdf: eerst naar een Word-document, daarna via LibreOffice. */
export async function convertMarkupToPdf(ctx: ConvertContext): Promise<ConvertResult> {
  const docx = await pandoc(ctx, "docx");
  return convertOffice(ctx, { input: docx });
}
