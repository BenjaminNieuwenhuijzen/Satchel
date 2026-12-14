import "server-only";
import fsp from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { ConvertError, run } from "../exec";
import type { ConvertContext, ConvertResult } from "../types";

const TIMEOUT_MS = 3 * 60 * 1000;

/** Exportfilters van LibreOffice per doelformaat. */
const EXPORT_FILTERS: Record<string, string> = {
  pdf: "pdf",
  docx: "docx:MS Word 2007 XML",
  odt: "odt:writer8",
  rtf: "rtf:Rich Text Format",
  txt: "txt:Text (encoded):UTF8",
  xlsx: "xlsx:Calc MS Excel 2007 XML",
  ods: "ods:calc8",
  // Komma als scheidingsteken, dubbele aanhalingstekens, UTF-8.
  csv: "csv:Text - txt - csv (StarCalc):44,34,76,1",
  pptx: "pptx:Impress MS PowerPoint 2007 XML",
  odp: "odp:impress8",
};

/**
 * Instellingen voor het wegwerpprofiel: geen macro's uitvoeren en geen
 * koppelingen naar externe bronnen volgen vanuit onvertrouwde documenten.
 */
const PROFILE_SETTINGS = `<?xml version="1.0" encoding="UTF-8"?>
<oor:items xmlns:oor="http://openoffice.org/2001/registry" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
<item oor:path="/org.openoffice.Office.Common/Security/Scripting"><prop oor:name="MacroSecurityLevel" oor:op="fuse"><value>3</value></prop></item>
<item oor:path="/org.openoffice.Office.Common/Security/Scripting"><prop oor:name="DisableMacrosExecution" oor:op="fuse"><value>true</value></prop></item>
<item oor:path="/org.openoffice.Office.Common/Security/Scripting"><prop oor:name="BlockUntrustedRefererLinks" oor:op="fuse"><value>true</value></prop></item>
</oor:items>
`;

export type OfficeOptions = {
  /** Ander invoerbestand dan ctx.input (bij conversies in twee stappen). */
  input?: string;
  /** Importfilter, bijvoorbeeld om een pdf als tekstdocument te openen. */
  importFilter?: string;
};

/**
 * Zet een document om met LibreOffice zonder scherm. Elke conversie krijgt een
 * eigen profielmap, zodat meerdere conversies naast elkaar kunnen draaien.
 */
export async function convertOffice(
  ctx: ConvertContext,
  options: OfficeOptions = {},
): Promise<ConvertResult> {
  const filter = EXPORT_FILTERS[ctx.target];
  if (!filter) throw new ConvertError(`LibreOffice kan niet schrijven naar ${ctx.target}.`);

  const input = options.input ?? ctx.input;
  const profile = path.join(ctx.workDir, "lo-profile");
  const outDir = path.join(ctx.workDir, "lo-out");
  await fsp.mkdir(path.join(profile, "user"), { recursive: true });
  await fsp.writeFile(path.join(profile, "user", "registrymodifications.xcu"), PROFILE_SETTINGS);

  const args = [
    "--headless",
    "--invisible",
    "--norestore",
    "--nolockcheck",
    "--nodefault",
    "--nofirststartwizard",
    `-env:UserInstallation=${pathToFileURL(profile).href}`,
  ];
  if (options.importFilter) args.push(`--infilter=${options.importFilter}`);
  args.push("--convert-to", filter, "--outdir", outDir, input);

  const { stdout, stderr } = await run("soffice", args, {
    cwd: ctx.workDir,
    home: ctx.workDir,
    timeoutMs: TIMEOUT_MS,
  });

  // LibreOffice meldt een mislukte conversie niet altijd via de exitcode.
  const out = path.join(outDir, `${path.parse(input).name}.${ctx.target}`);
  const stat = await fsp.stat(out).catch(() => null);
  if (!stat || stat.size === 0) {
    throw new ConvertError(
      "Het document kon niet worden geopend. Mogelijk is het beschadigd of met een wachtwoord beveiligd.",
      `${stdout}\n${stderr}`.trim().slice(-2000),
    );
  }
  return { path: out, ext: ctx.target };
}
