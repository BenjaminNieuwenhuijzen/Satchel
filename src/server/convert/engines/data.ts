import "server-only";
import fsp from "node:fs/promises";
import path from "node:path";
import { parse as parseCsv } from "csv-parse/sync";
import { stringify as stringifyCsv } from "csv-stringify/sync";
import YAML from "yaml";
import { ConvertError } from "../exec";
import type { ConvertContext, ConvertResult } from "../types";

/** Deze conversies gebeuren in het geheugen; grotere bestanden weigeren we. */
const MAX_BYTES = 25 * 1024 * 1024;

export async function convertData(ctx: ConvertContext): Promise<ConvertResult> {
  const stat = await fsp.stat(ctx.input);
  if (stat.size > MAX_BYTES) {
    throw new ConvertError("Dit bestand is te groot voor deze conversie (maximaal 25 MB).");
  }
  const text = (await fsp.readFile(ctx.input, "utf8")).replace(/^﻿/, "");

  const value = read(text, ctx.inputExt);
  const out = path.join(ctx.workDir, `output.${ctx.target}`);
  await fsp.writeFile(out, write(value, ctx.target));
  return { path: out, ext: ctx.target };
}

function read(text: string, ext: string): unknown {
  try {
    switch (ext) {
      case "json":
        return JSON.parse(text);
      case "yaml":
        return YAML.parse(text);
      case "csv":
        return parseCsv(text, {
          columns: true,
          skip_empty_lines: true,
          delimiter: detectDelimiter(text),
          relax_column_count: true,
        });
    }
  } catch (error) {
    throw new ConvertError(
      `Het bestand is geen geldig ${ext.toUpperCase()}-bestand.`,
      String(error),
    );
  }
  throw new ConvertError(`Onbekend dataformaat: ${ext}`);
}

function write(value: unknown, ext: string): string {
  switch (ext) {
    case "json":
      return `${JSON.stringify(value, null, 2)}\n`;
    case "yaml":
      return YAML.stringify(value);
    case "csv":
      return toCsv(value);
  }
  throw new ConvertError(`Onbekend dataformaat: ${ext}`);
}

/** Excel in Nederland schrijft CSV met puntkomma's; kies wat in de kopregel het meest voorkomt. */
function detectDelimiter(text: string): string {
  const lineEnd = text.search(/\r?\n/);
  const header = lineEnd === -1 ? text : text.slice(0, lineEnd);
  const counts = [",", ";", "\t"].map((char) => [char, header.split(char).length - 1] as const);
  counts.sort((a, b) => b[1] - a[1]);
  return counts[0][1] > 0 ? counts[0][0] : ",";
}

function toCsv(value: unknown): string {
  const rows = Array.isArray(value) ? value : [value];
  const isRecord = (row: unknown): row is Record<string, unknown> =>
    typeof row === "object" && row !== null && !Array.isArray(row);

  if (rows.length === 0 || !rows.every(isRecord)) {
    throw new ConvertError(
      "Voor CSV moet het bestand een lijst van objecten bevatten, met voor elke rij dezelfde velden.",
    );
  }

  const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  const flat = rows.map((row) =>
    columns.map((column) => {
      const cell = row[column];
      if (cell === null || cell === undefined) return "";
      return typeof cell === "object" ? JSON.stringify(cell) : String(cell);
    }),
  );
  return stringifyCsv([columns, ...flat]);
}
