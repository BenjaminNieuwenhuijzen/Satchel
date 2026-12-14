import "server-only";
import { canonicalExt } from "@/lib/formats";
import { convertData } from "./engines/data";
import { convertImage } from "./engines/images";
import { convertMarkup, convertMarkupToPdf } from "./engines/markup";
import { convertMedia, GIF_MAX_SECONDS } from "./engines/media";
import { convertOffice } from "./engines/office";
import { convertPdfToDocx, convertPdfToImages, convertPdfToText } from "./engines/pdf";
import type { Capabilities, Tool } from "./tools";
import type { ConvertContext, ConvertResult } from "./types";

/**
 * Een route zet elk formaat uit `from` om naar elk formaat uit `to`.
 * De volgorde in ROUTES bepaalt de voorkeur wanneer meerdere routes dezelfde
 * conversie kunnen doen, en de volgorde waarin doelformaten worden getoond.
 */
type Route = {
  from: readonly string[];
  to: readonly string[];
  needs: readonly Tool[];
  /** Vereist een pandoc-build die binnen de sandbox binaire formaten schrijft. */
  needsPandocBinary?: boolean;
  convert: (ctx: ConvertContext) => Promise<ConvertResult>;
};

const AUDIO_IN = ["mp3", "wav", "ogg", "opus", "flac", "m4a", "aac", "wma", "aiff"];
const AUDIO_OUT = ["mp3", "wav", "ogg", "flac", "m4a", "opus"];
const VIDEO_IN = ["mp4", "mov", "mkv", "webm", "avi"];

const ROUTES: readonly Route[] = [
  {
    from: ["jpg", "png", "webp", "avif", "gif", "tiff", "svg"],
    to: ["jpg", "png", "webp", "avif", "gif", "tiff", "pdf"],
    needs: [],
    convert: convertImage,
  },
  { from: ["gif"], to: ["mp4", "webm"], needs: ["ffmpeg"], convert: convertMedia },

  { from: ["pdf"], to: ["png", "jpg"], needs: ["poppler"], convert: convertPdfToImages },
  { from: ["pdf"], to: ["txt"], needs: ["poppler"], convert: convertPdfToText },
  { from: ["pdf"], to: ["docx"], needs: ["libreoffice"], convert: convertPdfToDocx },

  {
    from: ["docx", "doc", "odt", "rtf", "txt"],
    to: ["pdf", "docx", "odt", "rtf", "txt"],
    needs: ["libreoffice"],
    convert: convertOffice,
  },
  {
    from: ["xlsx", "xls", "ods", "csv"],
    to: ["pdf", "xlsx", "ods", "csv"],
    needs: ["libreoffice"],
    convert: convertOffice,
  },
  {
    from: ["pptx", "ppt", "odp"],
    to: ["pdf", "pptx", "odp"],
    needs: ["libreoffice"],
    convert: convertOffice,
  },

  {
    from: ["md", "html", "rst", "epub"],
    to: ["pdf"],
    needs: ["pandoc", "libreoffice"],
    needsPandocBinary: true,
    convert: convertMarkupToPdf,
  },
  {
    from: ["md", "html", "rst", "epub", "docx", "odt"],
    to: ["docx", "odt", "epub"],
    needs: ["pandoc"],
    needsPandocBinary: true,
    convert: convertMarkup,
  },
  {
    from: ["md", "html", "rst", "epub", "docx", "odt"],
    to: ["html", "md", "txt", "rst"],
    needs: ["pandoc"],
    convert: convertMarkup,
  },

  { from: AUDIO_IN, to: AUDIO_OUT, needs: ["ffmpeg"], convert: convertMedia },
  {
    from: VIDEO_IN,
    to: ["mp4", "webm", "mkv", "mov", "gif", "mp3", "wav", "m4a"],
    needs: ["ffmpeg"],
    convert: convertMedia,
  },

  { from: ["json", "yaml", "csv"], to: ["json", "yaml", "csv"], needs: [], convert: convertData },
];

function available(route: Route, caps: Capabilities): boolean {
  if (route.needsPandocBinary && !caps.pandocBinary) return false;
  return route.needs.every((tool) => caps.tools.has(tool));
}

/** De converter voor een bron- en doelformaat, of null als die conversie niet kan. */
export function findConverter(
  fromExt: string,
  toExt: string,
  caps: Capabilities,
): Route["convert"] | null {
  const from = canonicalExt(fromExt);
  const to = canonicalExt(toExt);
  if (from === to) return null;
  const route = ROUTES.find(
    (candidate) =>
      candidate.from.includes(from) && candidate.to.includes(to) && available(candidate, caps),
  );
  return route?.convert ?? null;
}

/** Alle formaten waarnaar een bestand met deze extensie kan worden omgezet. */
export function targetsFor(ext: string, caps: Capabilities): string[] {
  const from = canonicalExt(ext);
  const targets = new Set<string>();
  for (const route of ROUTES) {
    if (!route.from.includes(from) || !available(route, caps)) continue;
    for (const to of route.to) {
      if (to !== from) targets.add(to);
    }
  }
  return [...targets];
}

/** Toelichting bij conversies met een beperking die de gebruiker moet kennen. */
export function targetNote(fromExt: string, toExt: string): string | null {
  const from = canonicalExt(fromExt);
  const to = canonicalExt(toExt);
  if (from === "pdf" && to === "docx") return "Opmaak kan afwijken van het origineel";
  if (from === "pdf" && (to === "png" || to === "jpg")) return "Eén afbeelding per pagina";
  if (to === "gif" && VIDEO_IN.includes(from)) return `Eerste ${GIF_MAX_SECONDS} seconden, zonder geluid`;
  if (to === "jpg" && from !== "jpg") return "Transparantie wordt wit";
  return null;
}
