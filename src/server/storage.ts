import "server-only";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { config } from "./config";
import { newId } from "./ids";

/**
 * Bestanden staan op schijf onder DATA_DIR/storage/<gebruiker>/<bestand>.
 * Paden worden uitsluitend uit gegenereerde id's opgebouwd, nooit uit
 * bestandsnamen van gebruikers.
 */
const ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

function assertId(id: string): string {
  if (!ID_PATTERN.test(id)) throw new Error("Ongeldige id voor opslagpad");
  return id;
}

export function storagePath(userId: string, fileId: string): string {
  return path.join(config.dataDir, "storage", assertId(userId), assertId(fileId));
}

export function tmpRoot(): string {
  return path.join(config.dataDir, "tmp");
}

/** Maakt een unieke werkmap aan onder DATA_DIR/tmp. */
export async function makeTmpDir(prefix: string): Promise<string> {
  const dir = path.join(tmpRoot(), `${prefix}-${newId()}`);
  await fsp.mkdir(dir, { recursive: true });
  return dir;
}

/** Verplaatst een tijdelijk bestand naar de definitieve opslagplek. */
export async function moveIntoStorage(
  tmpPath: string,
  userId: string,
  fileId: string,
): Promise<void> {
  const target = storagePath(userId, fileId);
  await fsp.mkdir(path.dirname(target), { recursive: true });
  try {
    await fsp.rename(tmpPath, target);
  } catch (error) {
    // Andere schijf dan de tijdelijke map: kopiëren en origineel weggooien.
    if ((error as NodeJS.ErrnoException).code !== "EXDEV") throw error;
    await fsp.copyFile(tmpPath, target);
    await fsp.rm(tmpPath, { force: true });
  }
}

export async function removeStored(userId: string, fileId: string): Promise<void> {
  await fsp.rm(storagePath(userId, fileId), { force: true });
}

export async function removeUserStorage(userId: string): Promise<void> {
  await fsp.rm(path.join(config.dataDir, "storage", assertId(userId)), {
    recursive: true,
    force: true,
  });
}

/** Ruimt werkmappen op die na een crash zijn blijven staan. */
export function clearTmpRoot(): void {
  fs.rmSync(tmpRoot(), { recursive: true, force: true });
  fs.mkdirSync(tmpRoot(), { recursive: true });
}
