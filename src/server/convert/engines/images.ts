import "server-only";
import fsp from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { PDFDocument } from "pdf-lib";
import { ConvertError } from "../exec";
import type { ConvertContext, ConvertResult } from "../types";

/** Bovengrens tegen "decompressiebommen": kleine bestanden die enorm uitpakken. */
const MAX_PIXELS = 120_000_000;
const ANIMATED = new Set(["gif", "webp"]);
const A4 = { width: 595.28, height: 841.89 };
const PDF_MARGIN = 28;

function open(ctx: ConvertContext, animated: boolean) {
  return sharp(ctx.input, {
    animated,
    limitInputPixels: MAX_PIXELS,
    // Vectorafbeeldingen op dubbele resolutie renderen voor een scherp resultaat.
    density: ctx.inputExt === "svg" ? 144 : undefined,
  });
}

export async function convertImage(ctx: ConvertContext): Promise<ConvertResult> {
  const out = path.join(ctx.workDir, `output.${ctx.target}`);
  try {
    if (ctx.target === "pdf") {
      await fsp.writeFile(out, await imageToPdf(ctx));
      return { path: out, ext: "pdf" };
    }

    const keepAnimation = ANIMATED.has(ctx.inputExt) && ANIMATED.has(ctx.target);
    // Automatisch rechtzetten op basis van EXIF kan alleen bij één beeld.
    const image = keepAnimation ? open(ctx, true) : open(ctx, false).rotate();

    switch (ctx.target) {
      case "jpg":
        image.flatten({ background: "#ffffff" }).jpeg({ quality: 88, mozjpeg: true });
        break;
      case "png":
        image.png({ compressionLevel: 9 });
        break;
      case "webp":
        image.webp({ quality: 88 });
        break;
      case "avif":
        image.avif({ quality: 60 });
        break;
      case "gif":
        image.gif();
        break;
      case "tiff":
        image.tiff({ compression: "lzw" });
        break;
      default:
        throw new ConvertError(`Onbekend afbeeldingsformaat: ${ctx.target}`);
    }
    await image.toFile(out);
    return { path: out, ext: ctx.target };
  } catch (error) {
    if (error instanceof ConvertError) throw error;
    throw new ConvertError(
      "De afbeelding kon niet worden omgezet. Mogelijk is het bestand beschadigd of te groot.",
      String(error),
    );
  }
}

/** Plaatst de afbeelding passend op één A4-pagina (staand of liggend). */
async function imageToPdf(ctx: ConvertContext): Promise<Uint8Array> {
  const source = open(ctx, false).rotate();
  const { hasAlpha } = await open(ctx, false).metadata();

  const pdf = await PDFDocument.create();
  pdf.setTitle(ctx.title);
  const embedded = hasAlpha
    ? await pdf.embedPng(await source.png().toBuffer())
    : await pdf.embedJpg(await source.jpeg({ quality: 90 }).toBuffer());

  const landscape = embedded.width > embedded.height;
  const pageWidth = landscape ? A4.height : A4.width;
  const pageHeight = landscape ? A4.width : A4.height;
  const scale = Math.min(
    (pageWidth - 2 * PDF_MARGIN) / embedded.width,
    (pageHeight - 2 * PDF_MARGIN) / embedded.height,
  );
  const width = embedded.width * scale;
  const height = embedded.height * scale;

  const page = pdf.addPage([pageWidth, pageHeight]);
  page.drawImage(embedded, {
    x: (pageWidth - width) / 2,
    y: (pageHeight - height) / 2,
    width,
    height,
  });
  return pdf.save();
}
