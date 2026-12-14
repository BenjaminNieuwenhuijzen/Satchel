/**
 * Kennis over bestandstypen die zowel de server als de browser gebruikt:
 * weergavenaam, soort (voor het pictogram) en MIME-type.
 */
export type FileKind =
  | "document"
  | "spreadsheet"
  | "presentation"
  | "pdf"
  | "image"
  | "audio"
  | "video"
  | "data"
  | "markup"
  | "archive"
  | "other";

type FormatInfo = { label: string; kind: FileKind; mime: string };

const FORMATS: Record<string, FormatInfo> = {
  pdf: { label: "PDF", kind: "pdf", mime: "application/pdf" },

  docx: {
    label: "Word (DOCX)",
    kind: "document",
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  },
  doc: { label: "Word 97-2003 (DOC)", kind: "document", mime: "application/msword" },
  odt: { label: "OpenDocument-tekst (ODT)", kind: "document", mime: "application/vnd.oasis.opendocument.text" },
  rtf: { label: "Rich Text (RTF)", kind: "document", mime: "application/rtf" },
  txt: { label: "Platte tekst (TXT)", kind: "document", mime: "text/plain; charset=utf-8" },
  epub: { label: "E-book (EPUB)", kind: "document", mime: "application/epub+zip" },

  xlsx: {
    label: "Excel (XLSX)",
    kind: "spreadsheet",
    mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  },
  xls: { label: "Excel 97-2003 (XLS)", kind: "spreadsheet", mime: "application/vnd.ms-excel" },
  ods: { label: "OpenDocument-spreadsheet (ODS)", kind: "spreadsheet", mime: "application/vnd.oasis.opendocument.spreadsheet" },
  csv: { label: "CSV", kind: "spreadsheet", mime: "text/csv; charset=utf-8" },

  pptx: {
    label: "PowerPoint (PPTX)",
    kind: "presentation",
    mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  },
  ppt: { label: "PowerPoint 97-2003 (PPT)", kind: "presentation", mime: "application/vnd.ms-powerpoint" },
  odp: { label: "OpenDocument-presentatie (ODP)", kind: "presentation", mime: "application/vnd.oasis.opendocument.presentation" },

  md: { label: "Markdown", kind: "markup", mime: "text/markdown; charset=utf-8" },
  html: { label: "HTML", kind: "markup", mime: "text/html; charset=utf-8" },
  rst: { label: "reStructuredText", kind: "markup", mime: "text/x-rst; charset=utf-8" },

  json: { label: "JSON", kind: "data", mime: "application/json" },
  yaml: { label: "YAML", kind: "data", mime: "application/yaml" },
  xml: { label: "XML", kind: "data", mime: "application/xml" },

  jpg: { label: "JPG", kind: "image", mime: "image/jpeg" },
  png: { label: "PNG", kind: "image", mime: "image/png" },
  webp: { label: "WebP", kind: "image", mime: "image/webp" },
  avif: { label: "AVIF", kind: "image", mime: "image/avif" },
  gif: { label: "GIF", kind: "image", mime: "image/gif" },
  tiff: { label: "TIFF", kind: "image", mime: "image/tiff" },
  svg: { label: "SVG", kind: "image", mime: "image/svg+xml" },
  bmp: { label: "BMP", kind: "image", mime: "image/bmp" },
  heic: { label: "HEIC", kind: "image", mime: "image/heic" },

  mp3: { label: "MP3", kind: "audio", mime: "audio/mpeg" },
  wav: { label: "WAV", kind: "audio", mime: "audio/wav" },
  ogg: { label: "Ogg Vorbis", kind: "audio", mime: "audio/ogg" },
  flac: { label: "FLAC", kind: "audio", mime: "audio/flac" },
  m4a: { label: "M4A (AAC)", kind: "audio", mime: "audio/mp4" },
  aac: { label: "AAC", kind: "audio", mime: "audio/aac" },
  opus: { label: "Opus", kind: "audio", mime: "audio/ogg" },
  wma: { label: "WMA", kind: "audio", mime: "audio/x-ms-wma" },
  aiff: { label: "AIFF", kind: "audio", mime: "audio/aiff" },

  mp4: { label: "MP4", kind: "video", mime: "video/mp4" },
  webm: { label: "WebM", kind: "video", mime: "video/webm" },
  mov: { label: "QuickTime (MOV)", kind: "video", mime: "video/quicktime" },
  mkv: { label: "Matroska (MKV)", kind: "video", mime: "video/x-matroska" },
  avi: { label: "AVI", kind: "video", mime: "video/x-msvideo" },

  zip: { label: "ZIP-archief", kind: "archive", mime: "application/zip" },
  rar: { label: "RAR-archief", kind: "archive", mime: "application/vnd.rar" },
  "7z": { label: "7-Zip-archief", kind: "archive", mime: "application/x-7z-compressed" },
  gz: { label: "Gzip-archief", kind: "archive", mime: "application/gzip" },
  tar: { label: "Tar-archief", kind: "archive", mime: "application/x-tar" },
};

/** Andere schrijfwijzen van dezelfde extensie. */
const ALIASES: Record<string, string> = {
  jpeg: "jpg",
  jpe: "jpg",
  tif: "tiff",
  htm: "html",
  markdown: "md",
  yml: "yaml",
  oga: "ogg",
  m4v: "mp4",
  aif: "aiff",
  heif: "heic",
  text: "txt",
};

/** Zet een extensie om naar de vorm waaronder het formaat bekend is. */
export function canonicalExt(ext: string): string {
  const lower = ext.toLowerCase().replace(/^\./, "");
  return ALIASES[lower] ?? lower;
}

export function formatInfo(ext: string): FormatInfo | null {
  return FORMATS[canonicalExt(ext)] ?? null;
}

export function formatLabel(ext: string): string {
  return formatInfo(ext)?.label ?? (ext ? ext.toUpperCase() : "Onbekend");
}

/** Korte aanduiding voor op een bestandslabel, bijvoorbeeld "PDF". */
export function shortLabel(ext: string): string {
  return canonicalExt(ext).toUpperCase() || "?";
}

export function kindOf(ext: string): FileKind {
  return formatInfo(ext)?.kind ?? "other";
}

export function mimeOf(ext: string): string {
  return formatInfo(ext)?.mime ?? "application/octet-stream";
}

export const KIND_LABELS: Record<FileKind, string> = {
  document: "Document",
  spreadsheet: "Spreadsheet",
  presentation: "Presentatie",
  pdf: "PDF",
  image: "Afbeelding",
  audio: "Audio",
  video: "Video",
  data: "Data",
  markup: "Opmaaktaal",
  archive: "Archief",
  other: "Overig",
};
