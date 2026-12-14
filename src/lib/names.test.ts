import { describe, expect, it } from "vitest";
import {
  contentDisposition,
  extensionOf,
  sanitizeFileName,
  stemOf,
  uniqueNames,
} from "./names";

describe("sanitizeFileName", () => {
  it("houdt alleen het laatste padonderdeel over", () => {
    expect(sanitizeFileName("../../etc/passwd")).toBe("passwd");
    expect(sanitizeFileName("C:\\Users\\anna\\rapport.docx")).toBe("rapport.docx");
  });

  it("verwijdert stuurtekens en tekens die in bestandsnamen niet mogen", () => {
    expect(sanitizeFileName('a\u0000b<c>:"d|e?f*.txt')).toBe("abcdef.txt");
    expect(sanitizeFileName("regel\r\nX-Injected: 1.pdf")).toBe("regelX-Injected 1.pdf");
  });

  it("haalt punten aan het begin en punten of spaties aan het eind weg", () => {
    expect(sanitizeFileName("...verborgen")).toBe("verborgen");
    expect(sanitizeFileName("naam.txt. . ")).toBe("naam.txt");
  });

  it("geeft een standaardnaam als er niets overblijft", () => {
    expect(sanitizeFileName("")).toBe("bestand");
    expect(sanitizeFileName("///")).toBe("bestand");
    expect(sanitizeFileName("..")).toBe("bestand");
  });

  it("kort lange namen in en bewaart de extensie", () => {
    const name = sanitizeFileName(`${"a".repeat(400)}.pdf`);
    expect(name).toHaveLength(180);
    expect(name.endsWith(".pdf")).toBe(true);
  });
});

describe("extensionOf en stemOf", () => {
  it("splitst naam en extensie", () => {
    expect(extensionOf("Foto.JPG")).toBe("jpg");
    expect(stemOf("Foto.JPG")).toBe("Foto");
    expect(extensionOf("archief.tar.gz")).toBe("gz");
    expect(stemOf("archief.tar.gz")).toBe("archief.tar");
  });

  it("ziet geen extensie in namen zonder bruikbare extensie", () => {
    for (const name of ["LEESMIJ", ".env", "naam.", "v1.2 definitief"]) {
      expect(extensionOf(name)).toBe("");
      expect(stemOf(name)).toBe(name);
    }
  });
});

describe("contentDisposition", () => {
  it("levert een ASCII-terugval en een UTF-8-naam", () => {
    expect(contentDisposition("één offerte.pdf")).toBe(
      "attachment; filename=\"__n offerte.pdf\"; filename*=UTF-8''%C3%A9%C3%A9n%20offerte.pdf",
    );
  });

  it("laat aanhalingstekens en backslashes de header niet breken", () => {
    const value = contentDisposition('a"b\\c.txt');
    expect(value).toContain('filename="a_b_c.txt"');
    expect(value).toContain("filename*=UTF-8''a%22b%5Cc.txt");
  });
});

describe("uniqueNames", () => {
  it("nummert dubbele namen, ongeacht hoofdletters", () => {
    expect(uniqueNames(["a.pdf", "A.pdf", "a.pdf", "b"])).toEqual([
      "a.pdf",
      "A (2).pdf",
      "a (3).pdf",
      "b",
    ]);
  });

  it("nummert namen zonder extensie achteraan", () => {
    expect(uniqueNames(["notitie", "notitie"])).toEqual(["notitie", "notitie (2)"]);
  });
});
