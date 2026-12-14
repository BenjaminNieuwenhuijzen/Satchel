import "server-only";
import fsp from "node:fs/promises";
import path from "node:path";
import { canonicalExt } from "@/lib/formats";
import { stemOf } from "@/lib/names";
import { planFor } from "@/lib/plans";
import { config } from "../config";
import { db, now } from "../db";
import { adoptFile, getFile, storageUsed, type FileRow } from "../files";
import { newId } from "../ids";
import { clearTmpRoot, makeTmpDir, storagePath } from "../storage";
import { ConvertError } from "./exec";
import { findConverter } from "./registry";
import { capabilities } from "./tools";

export type ConversionStatus = "queued" | "running" | "done" | "failed";

export type ConversionRow = {
  id: string;
  user_id: string;
  source_file_id: string | null;
  source_name: string;
  target: string;
  status: ConversionStatus;
  error: string | null;
  output_file_id: string | null;
  created_at: number;
  started_at: number | null;
  finished_at: number | null;
};

const HOUR_MS = 60 * 60 * 1000;
/** Zo lang blijft een afgeronde conversie als melding in het overzicht staan. */
const DONE_VISIBLE_MS = HOUR_MS;
/** Een mislukte conversie blijft langer staan, zodat de reden niet gemist wordt. */
const FAILED_VISIBLE_MS = 24 * HOUR_MS;
/** Oudere regels zijn nergens meer voor nodig (de maandtelling kijkt maximaal 31 dagen terug). */
const KEEP_MS = 62 * 24 * HOUR_MS;

/** Wat de gebruiker te zien krijgt: lopend werk plus recent afgeronde of mislukte conversies. */
export function listRecentConversions(userId: string): ConversionRow[] {
  const time = now();
  return db()
    .prepare(
      `SELECT * FROM conversions
        WHERE user_id = ? AND dismissed_at IS NULL
          AND (status IN ('queued', 'running')
               OR (status = 'done' AND finished_at > ?)
               OR (status = 'failed' AND finished_at > ?))
        ORDER BY created_at DESC, rowid DESC`,
    )
    .all(userId, time - DONE_VISIBLE_MS, time - FAILED_VISIBLE_MS) as ConversionRow[];
}

/** Conversies die nog wachten of bezig zijn. */
export function pendingConversions(userId: string): ConversionRow[] {
  return db()
    .prepare("SELECT * FROM conversions WHERE user_id = ? AND status IN ('queued', 'running')")
    .all(userId) as ConversionRow[];
}

/**
 * Telt voor de maandlimiet. Weggeklikte meldingen tellen gewoon mee; mislukte
 * conversies niet, want daar heeft de gebruiker niets aan gehad.
 */
export function conversionsThisMonth(userId: string): number {
  const start = new Date();
  start.setUTCDate(1);
  start.setUTCHours(0, 0, 0, 0);
  const row = db()
    .prepare(
      `SELECT COUNT(*) AS total FROM conversions
        WHERE user_id = ? AND created_at >= ? AND status != 'failed'`,
    )
    .get(userId, start.getTime()) as { total: number };
  return row.total;
}

export function enqueueConversion(file: FileRow, target: string): ConversionRow {
  const row: ConversionRow = {
    id: newId(),
    user_id: file.user_id,
    source_file_id: file.id,
    source_name: file.name,
    target: canonicalExt(target),
    status: "queued",
    error: null,
    output_file_id: null,
    created_at: now(),
    started_at: null,
    finished_at: null,
  };
  db()
    .prepare(
      `INSERT INTO conversions
         (id, user_id, source_file_id, source_name, target, status, created_at)
       VALUES (@id, @user_id, @source_file_id, @source_name, @target, @status, @created_at)`,
    )
    .run(row);
  kick();
  return row;
}

/**
 * Haalt afgeronde of mislukte conversies uit het overzicht: één bepaalde, of
 * allemaal. De regel zelf blijft staan, anders zou wegklikken de maandlimiet
 * weer vrijmaken.
 */
export function dismissConversions(userId: string, conversionId?: string): number {
  const result = db()
    .prepare(
      `UPDATE conversions SET dismissed_at = @time
        WHERE user_id = @userId AND dismissed_at IS NULL AND status IN ('done', 'failed')
          AND (@id IS NULL OR id = @id)`,
    )
    .run({ time: now(), userId, id: conversionId ?? null });
  return result.changes;
}

// ---------------------------------------------------------------------------
// Uitvoering
//
// De wachtrij leeft in de database, de uitvoering in dit proces. Dat past bij
// één server; wie wil opschalen verplaatst `runJob` naar aparte workers die
// dezelfde tabel uitlezen.
// ---------------------------------------------------------------------------

type WorkerState = { started: boolean; active: number; timer?: NodeJS.Timeout };

const globalStore = globalThis as unknown as { __satchelWorker?: WorkerState };
const state = (globalStore.__satchelWorker ??= { started: false, active: 0 });

/** Start de verwerking; wordt één keer aangeroepen bij het opstarten van de server. */
export function startWorker(): void {
  if (state.started) return;
  state.started = true;

  // Na een herstart draait er niets meer: zet onderbroken werk terug in de rij
  // en gooi achtergebleven werkmappen weg.
  db().prepare("UPDATE conversions SET status = 'queued', started_at = NULL WHERE status = 'running'").run();
  clearTmpRoot();
  prune();

  state.timer = setInterval(kick, 5000);
  state.timer.unref();
  setInterval(prune, HOUR_MS).unref();
  kick();
}

function prune(): void {
  db()
    .prepare("DELETE FROM conversions WHERE created_at < ? AND status IN ('done', 'failed')")
    .run(now() - KEEP_MS);
}

function kick(): void {
  if (!state.started) return;
  while (state.active < config.convertConcurrency) {
    const job = claimNext();
    if (!job) return;
    state.active += 1;
    void runJob(job).finally(() => {
      state.active -= 1;
      kick();
    });
  }
}

/**
 * Pakt de oudste wachtende conversie. Per gebruiker draait er één tegelijk,
 * zodat iemand met een lange rij de anderen niet blokkeert.
 */
function claimNext(): ConversionRow | null {
  const row = db()
    .prepare(
      `UPDATE conversions SET status = 'running', started_at = ?
        WHERE id = (
          SELECT c.id FROM conversions c
           WHERE c.status = 'queued'
             AND NOT EXISTS (
               SELECT 1 FROM conversions r
                WHERE r.user_id = c.user_id AND r.status = 'running'
             )
           ORDER BY c.created_at
           LIMIT 1
        )
        RETURNING *`,
    )
    .get(now()) as ConversionRow | undefined;
  return row ?? null;
}

function finish(id: string, fields: { error: string } | { outputFileId: string }): void {
  if ("error" in fields) {
    db()
      .prepare("UPDATE conversions SET status = 'failed', error = ?, finished_at = ? WHERE id = ?")
      .run(fields.error, now(), id);
  } else {
    db()
      .prepare(
        "UPDATE conversions SET status = 'done', output_file_id = ?, finished_at = ? WHERE id = ?",
      )
      .run(fields.outputFileId, now(), id);
  }
}

async function runJob(job: ConversionRow): Promise<void> {
  let workDir: string | null = null;
  try {
    const source = job.source_file_id ? getFile(job.user_id, job.source_file_id) : null;
    if (!source) throw new ConvertError("Het bronbestand is verwijderd voordat de conversie begon.");

    const convert = findConverter(source.ext, job.target, await capabilities());
    if (!convert) throw new ConvertError("Deze conversie wordt niet (meer) ondersteund.");

    // Werk op een kopie in een lege map: conversieprogramma's zien zo alleen
    // dit ene bestand en kunnen het origineel niet aantasten.
    workDir = await makeTmpDir("job");
    const input = path.join(workDir, `input.${source.ext}`);
    await fsp.copyFile(storagePath(source.user_id, source.id), input);

    const result = await convert({
      input,
      inputExt: source.ext,
      target: job.target,
      workDir,
      title: stemOf(source.name),
    });

    const { size } = await fsp.stat(result.path);
    const user = db().prepare("SELECT plan FROM users WHERE id = ?").get(job.user_id) as
      | { plan: string }
      | undefined;
    if (!user) return; // Account is intussen verwijderd.
    if (storageUsed(job.user_id) + size > planFor(user.plan).storageBytes) {
      throw new ConvertError("Je opslag is vol. Verwijder bestanden en probeer het opnieuw.");
    }

    const output = await adoptFile({
      userId: job.user_id,
      name: `${stemOf(source.name)}${result.suffix ?? ""}.${result.ext}`,
      size,
      tmpPath: result.path,
      origin: "conversion",
    });
    finish(job.id, { outputFileId: output.id });
  } catch (error) {
    if (error instanceof ConvertError) {
      if (error.detail) console.warn(`[satchel] conversie ${job.id} mislukt: ${error.detail}`);
      finish(job.id, { error: error.message });
    } else {
      console.error(`[satchel] conversie ${job.id} mislukt door een onverwachte fout`, error);
      finish(job.id, { error: "Er ging iets mis bij het omzetten van dit bestand." });
    }
  } finally {
    if (workDir) await fsp.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}
