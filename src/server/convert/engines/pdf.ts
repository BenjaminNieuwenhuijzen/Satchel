import "server-only";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import yazl from "yazl";
import { ConvertError, run } from "../exec";
import type { ConvertContext, ConvertResult } from "../types";
import { convertOffice } from "./office";

const TIMEOUT_MS = 5 * 60 * 1000;
const RENDER_DPI = 150;

/** Pdf naar afbeeldingen: één per pagina, als zip bij meer dan één pagina. */
export async function convertPdfToImages(ctx: ConvertContext): Promise<ConvertResult> {
  const pagesDir = path.join(ctx.workDir, "pages");
  await fsp.mkdir(pagesDir);
  await run(
    "pdftoppm",
    ["-r", String(RENDER_DPI), ctx.target === "jpg" ? "-jpeg" : "-png", ctx.input, path.join(pagesDir, "page")],
    { cwd: ctx.workDir, timeoutMs: TIMEOUT_MS },
  );

  // pdftoppm vult paginanummers aan met nullen, dus alfabetisch = paginavolgorde.
  const pages = (await fsp.readdir(pagesDir)).sort();
  if (pages.length === 0) throw new ConvertError("Deze pdf bevat geen pagina's.");
  if (pages.length === 1) {
    return { path: path.join(pagesDir, pages[0]), ext: ctx.target };
  }

  const out = path.join(ctx.workDir, "output.zip");
  const zip = new yazl.ZipFile();
  pages.forEach((page, index) => {
    zip.addFile(path.join(pagesDir, page), `${ctx.title}-${index + 1}.${ctx.target}`);
  });
  zip.end();
  await pipeline(zip.outputStream, fs.createWriteStream(out));
  return { path: out, ext: "zip", suffix: `-${ctx.target}` };
}

export async function convertPdfToText(ctx: ConvertContext): Promise<ConvertResult> {
  const out = path.join(ctx.workDir, "output.txt");
  await run("pdftotext", ["-layout", "-enc", "UTF-8", ctx.input, out], {
    cwd: ctx.workDir,
    timeoutMs: TIMEOUT_MS,
  });
  return { path: out, ext: "txt" };
}

/** Pdf naar Word via de pdf-import van LibreOffice. De opmaak is een benadering. */
export function convertPdfToDocx(ctx: ConvertContext): Promise<ConvertResult> {
  return convertOffice(ctx, { importFilter: "writer_pdf_import" });
}
