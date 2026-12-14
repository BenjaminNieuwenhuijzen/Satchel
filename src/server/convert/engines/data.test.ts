import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ConvertError } from "../exec";
import { convertData } from "./data";

let workDir: string;

beforeEach(async () => {
  workDir = await fsp.mkdtemp(path.join(os.tmpdir(), "satchel-test-"));
});
afterEach(async () => {
  await fsp.rm(workDir, { recursive: true, force: true });
});

async function convert(content: string, inputExt: string, target: string): Promise<string> {
  const input = path.join(workDir, `input.${inputExt}`);
  await fsp.writeFile(input, content);
  const result = await convertData({ input, inputExt, target, workDir, title: "test" });
  expect(result.ext).toBe(target);
  return fsp.readFile(result.path, "utf8");
}

describe("convertData", () => {
  it("zet JSON om naar YAML en terug", async () => {
    const data = { naam: "Satchel", tags: ["a", "b"], genest: { aantal: 3, actief: true } };
    const yaml = await convert(JSON.stringify(data), "json", "yaml");
    expect(yaml).toContain("naam: Satchel");
    expect(JSON.parse(await convert(yaml, "yaml", "json"))).toEqual(data);
  });

  it("leest CSV met komma's als lijst van objecten", async () => {
    const json = await convert('naam,stad\nAnna,"Den Haag"\nBob,Utrecht\n', "csv", "json");
    expect(JSON.parse(json)).toEqual([
      { naam: "Anna", stad: "Den Haag" },
      { naam: "Bob", stad: "Utrecht" },
    ]);
  });

  it("herkent puntkomma's (Excel in Nederland) en een BOM", async () => {
    const json = await convert("\uFEFFnaam;bedrag\r\nAnna;12,50\r\n", "csv", "json");
    expect(JSON.parse(json)).toEqual([{ naam: "Anna", bedrag: "12,50" }]);
  });

  it("schrijft CSV met alle voorkomende kolommen en zet lastige waarden tussen aanhalingstekens", async () => {
    const csv = await convert(
      JSON.stringify([
        { naam: "Anna", opmerking: 'zei "hoi", en ging' },
        { naam: "Bob", extra: { a: 1 }, leeg: null },
      ]),
      "json",
      "csv",
    );
    expect(csv.split("\n")).toEqual([
      "naam,opmerking,extra,leeg",
      'Anna,"zei ""hoi"", en ging",,',
      'Bob,,"{""a"":1}",',
      "",
    ]);
  });

  it("maakt van één object een CSV met één rij", async () => {
    expect(await convert("a: 1\nb: twee\n", "yaml", "csv")).toBe("a,b\n1,twee\n");
  });

  it("weigert data die geen tabel is voor CSV", async () => {
    await expect(convert("[1, 2, 3]", "json", "csv")).rejects.toBeInstanceOf(ConvertError);
    await expect(convert("[]", "json", "csv")).rejects.toBeInstanceOf(ConvertError);
  });

  it("meldt ongeldige invoer als conversiefout", async () => {
    await expect(convert("{ niet: geldig", "json", "yaml")).rejects.toThrow(/geen geldig JSON/);
  });
});
