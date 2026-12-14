import "server-only";
import type { ConversionItem, FileItem, FilesPayload, Usage } from "@/lib/api-types";
import { formatLabel, kindOf } from "@/lib/formats";
import { planFor } from "@/lib/plans";
import type { CurrentUser } from "./auth/session";
import {
  conversionsThisMonth,
  listRecentConversions,
  type ConversionRow,
} from "./convert/queue";
import { targetNote, targetsFor } from "./convert/registry";
import { capabilities, type Capabilities } from "./convert/tools";
import { db, now } from "./db";
import { listFiles, storageUsed, type FileRow } from "./files";

export function toFileItem(file: FileRow, caps: Capabilities, sharedIn = 0): FileItem {
  return {
    id: file.id,
    name: file.name,
    ext: file.ext,
    size: file.size,
    origin: file.origin,
    createdAt: file.created_at,
    sharedIn,
    targets: targetsFor(file.ext, caps).map((ext) => ({
      ext,
      label: formatLabel(ext),
      kind: kindOf(ext),
      note: targetNote(file.ext, ext),
    })),
  };
}

export function toConversionItem(row: ConversionRow): ConversionItem {
  return {
    id: row.id,
    sourceFileId: row.source_file_id,
    sourceName: row.source_name,
    target: row.target,
    status: row.status,
    error: row.error,
    outputFileId: row.output_file_id,
    createdAt: row.created_at,
    finishedAt: row.finished_at,
  };
}

export function usageFor(user: CurrentUser): Usage {
  const plan = planFor(user.plan);
  return {
    planLabel: plan.label,
    storageUsed: storageUsed(user.id),
    storageLimit: plan.storageBytes,
    maxFileBytes: plan.maxFileBytes,
    conversionsUsed: conversionsThisMonth(user.id),
    conversionsLimit: plan.conversionsPerMonth,
  };
}

/** Per bestand het aantal actieve verzendingen waar het in zit. */
function sharedCounts(userId: string): Map<string, number> {
  const rows = db()
    .prepare(
      `SELECT tf.file_id AS id, COUNT(*) AS total
         FROM transfer_files tf JOIN transfers t ON t.id = tf.transfer_id
        WHERE t.user_id = ? AND t.revoked_at IS NULL AND t.expires_at > ?
        GROUP BY tf.file_id`,
    )
    .all(userId, now()) as { id: string; total: number }[];
  return new Map(rows.map((row) => [row.id, row.total]));
}

/** Alles wat het bestandenoverzicht nodig heeft, in één keer. */
export async function filesOverview(user: CurrentUser): Promise<FilesPayload> {
  const caps = await capabilities();
  const shared = sharedCounts(user.id);
  return {
    files: listFiles(user.id).map((file) => toFileItem(file, caps, shared.get(file.id) ?? 0)),
    conversions: listRecentConversions(user.id).map(toConversionItem),
    usage: usageFor(user),
  };
}
