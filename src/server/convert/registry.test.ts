import { describe, expect, it } from "vitest";
import { findConverter, targetNote, targetsFor } from "./registry";
import type { Capabilities, Tool } from "./tools";

const caps = (tools: Tool[], pandocBinary = true): Capabilities => ({
  tools: new Set(tools),
  pandocBinary,
});
const ALL = caps(["libreoffice", "pandoc", "ffmpeg", "poppler"]);
const NONE = caps([], false);

describe("findConverter", () => {
  it("kent de gangbare conversies", () => {
    const pairs = [
      ["docx", "pdf"],
      ["pdf", "docx"],
      ["pdf", "png"],
      ["xlsx", "csv"],
      ["pptx", "pdf"],
      ["md", "pdf"],
      ["md", "docx"],
      ["png", "webp"],
      ["mp4", "mp3"],
      ["wav", "flac"],
      ["json", "yaml"],
    ];
    for (const [from, to] of pairs) {
      expect(findConverter(from, to, ALL), `${from} → ${to}`).not.toBeNull();
    }
  });

  it("begrijpt hoofdletters en alternatieve extensies", () => {
    expect(findConverter("JPEG", "png", ALL)).not.toBeNull();
    expect(findConverter("yml", "json", ALL)).not.toBeNull();
    expect(findConverter("htm", "md", ALL)).not.toBeNull();
  });

  it("weigert onzinnige conversies en hetzelfde formaat", () => {
    expect(findConverter("mp3", "docx", ALL)).toBeNull();
    expect(findConverter("png", "png", ALL)).toBeNull();
    expect(findConverter("jpeg", "jpg", ALL)).toBeNull();
    expect(findConverter("exe", "pdf", ALL)).toBeNull();
  });

  it("biedt zonder externe programma's alleen ingebouwde conversies aan", () => {
    expect(findConverter("png", "jpg", NONE)).not.toBeNull();
    expect(findConverter("csv", "json", NONE)).not.toBeNull();
    expect(findConverter("docx", "pdf", NONE)).toBeNull();
    expect(findConverter("mp4", "mp3", NONE)).toBeNull();
  });

  it("slaat binaire pandoc-uitvoer over als de sandbox die niet kan schrijven", () => {
    const limited = caps(["pandoc", "libreoffice"], false);
    expect(findConverter("md", "docx", limited)).toBeNull();
    expect(findConverter("md", "pdf", limited)).toBeNull();
    expect(findConverter("md", "html", limited)).not.toBeNull();
  });
});

describe("targetsFor", () => {
  it("noemt het bronformaat zelf niet", () => {
    for (const ext of ["docx", "png", "csv", "mp3", "mp4", "json", "pdf"]) {
      expect(targetsFor(ext, ALL)).not.toContain(ext);
    }
  });

  it("geeft alleen doelen waarvoor ook een converter bestaat", () => {
    for (const ext of ["docx", "odt", "csv", "gif", "pdf", "md", "mp4", "aac", "svg"]) {
      for (const subset of [ALL, NONE, caps(["ffmpeg"]), caps(["pandoc"], false)]) {
        for (const target of targetsFor(ext, subset)) {
          expect(findConverter(ext, target, subset), `${ext} → ${target}`).not.toBeNull();
        }
      }
    }
  });

  it("combineert routes zonder dubbelen", () => {
    const targets = targetsFor("csv", ALL);
    expect(new Set(targets).size).toBe(targets.length);
    expect(targets).toEqual(expect.arrayContaining(["xlsx", "pdf", "json", "yaml"]));
  });

  it("is leeg voor onbekende bestandstypen", () => {
    expect(targetsFor("exe", ALL)).toEqual([]);
    expect(targetsFor("", ALL)).toEqual([]);
  });
});

describe("targetNote", () => {
  it("waarschuwt bij conversies met een beperking", () => {
    expect(targetNote("pdf", "docx")).toMatch(/opmaak/i);
    expect(targetNote("pdf", "png")).toMatch(/pagina/);
    expect(targetNote("mp4", "gif")).toMatch(/seconden/);
    expect(targetNote("png", "jpg")).toMatch(/transparantie/i);
    expect(targetNote("docx", "pdf")).toBeNull();
  });
});
