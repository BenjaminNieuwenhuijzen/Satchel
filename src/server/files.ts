import "server-only";
import { canonicalExt } from "@/lib/formats";
import { extensionOf, sanitizeFileName } from "@/lib/names";
import { db, now } from "./db";
import { newId } from "./ids";
import { moveIntoStorage, removeStored } from "./storage";

export type FileRow = {
  id: string;
  user_id: string;
  name: string;
  ext: string;
  size: number;
  origin: "upload" | "conversion";
  created_at: number;
};

export function listFiles(userId: string): FileRow[] {
  return db()
    .prepare("SELECT * FROM files WHERE user_id = ? ORDER BY created_at DESC, id DESC")
    .all(userId) as FileRow[];
}

export function getFile(userId: string, fileId: string): FileRow | null {
  const row = db()
    .prepare("SELECT * FROM files WHERE id = ? AND user_id = ?")
    .get(fileId, userId) as FileRow | undefined;
  return row ?? null;
}

/** Alleen de bestanden die van deze gebruiker zijn, in de gevraagde volgorde. */
export function getFiles(userId: string, fileIds: string[]): FileRow[] {
  const unique = [...new Set(fileIds)];
  return unique
    .map((id) => getFile(userId, id))
    .filter((row): row is FileRow => row !== null);
}

export function storageUsed(userId: string): number {
  const row = db()
    .prepare("SELECT COALESCE(SUM(size), 0) AS total FROM files WHERE user_id = ?")
    .get(userId) as { total: number };
  return row.total;
}

/**
 * Registreert een bestand dat al op schijf staat (in een tijdelijke map) en
 * verplaatst het naar de opslag. De rij wordt pas aangemaakt als het bestand
 * op zijn plek staat, zodat er nooit een rij zonder bestand bestaat.
 */
export async function adoptFile(input: {
  userId: string;
  name: string;
  size: number;
  tmpPath: string;
  origin: FileRow["origin"];
}): Promise<FileRow> {
  const name = sanitizeFileName(input.name);
  const row: FileRow = {
    id: newId(),
    user_id: input.userId,
    name,
    ext: canonicalExt(extensionOf(name)),
    size: input.size,
    origin: input.origin,
    created_at: now(),
  };
  await moveIntoStorage(input.tmpPath, row.user_id, row.id);
  try {
    db()
      .prepare(
        `INSERT INTO files (id, user_id, name, ext, size, origin, created_at)
         VALUES (@id, @user_id, @name, @ext, @size, @origin, @created_at)`,
      )
      .run(row);
  } catch (error) {
    await removeStored(row.user_id, row.id);
    throw error;
  }
  return row;
}

export async function deleteFile(userId: string, fileId: string): Promise<boolean> {
  const result = db().prepare("DELETE FROM files WHERE id = ? AND user_id = ?").run(fileId, userId);
  if (result.changes === 0) return false;
  await removeStored(userId, fileId);
  return true;
}
