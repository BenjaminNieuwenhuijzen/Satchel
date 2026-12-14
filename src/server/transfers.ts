import "server-only";
import { cookies } from "next/headers";
import { hashPassword, verifyPassword } from "./auth/password";
import { config } from "./config";
import { db, now } from "./db";
import type { FileRow } from "./files";
import { newId, newToken, sha256 } from "./ids";

const DAY_MS = 24 * 60 * 60 * 1000;
const UNLOCK_MS = 12 * 60 * 60 * 1000;

export type TransferRow = {
  id: string;
  user_id: string;
  token: string;
  title: string;
  message: string | null;
  password_hash: string | null;
  expires_at: number;
  revoked_at: number | null;
  download_count: number;
  last_download_at: number | null;
  created_at: number;
};

export type RecipientStatus = "pending" | "sent" | "logged" | "failed";

export type RecipientRow = {
  id: string;
  transfer_id: string;
  email: string;
  status: RecipientStatus;
  error: string | null;
  created_at: number;
  sent_at: number | null;
};

export type TransferState = "active" | "expired" | "revoked";

export function transferState(transfer: TransferRow): TransferState {
  if (transfer.revoked_at !== null) return "revoked";
  if (transfer.expires_at <= now()) return "expired";
  return "active";
}

export type TransferSummary = TransferRow & {
  file_count: number;
  total_size: number;
  recipient_count: number;
};

export function listTransfers(userId: string): TransferSummary[] {
  return db()
    .prepare(
      `SELECT t.*,
              (SELECT COUNT(*) FROM transfer_files tf WHERE tf.transfer_id = t.id) AS file_count,
              (SELECT COALESCE(SUM(f.size), 0)
                 FROM transfer_files tf JOIN files f ON f.id = tf.file_id
                WHERE tf.transfer_id = t.id) AS total_size,
              (SELECT COUNT(*) FROM transfer_recipients r WHERE r.transfer_id = t.id) AS recipient_count
         FROM transfers t
        WHERE t.user_id = ?
        ORDER BY t.created_at DESC`,
    )
    .all(userId) as TransferSummary[];
}

export function getTransfer(userId: string, transferId: string): TransferRow | null {
  const row = db()
    .prepare("SELECT * FROM transfers WHERE id = ? AND user_id = ?")
    .get(transferId, userId) as TransferRow | undefined;
  return row ?? null;
}

export function getTransferFiles(transferId: string): FileRow[] {
  return db()
    .prepare(
      `SELECT f.* FROM transfer_files tf JOIN files f ON f.id = tf.file_id
        WHERE tf.transfer_id = ? ORDER BY tf.position`,
    )
    .all(transferId) as FileRow[];
}

export function getRecipients(transferId: string): RecipientRow[] {
  return db()
    .prepare("SELECT * FROM transfer_recipients WHERE transfer_id = ? ORDER BY created_at, email")
    .all(transferId) as RecipientRow[];
}

export function recipientsLastDay(userId: string): number {
  const row = db()
    .prepare(
      `SELECT COUNT(*) AS total
         FROM transfer_recipients r JOIN transfers t ON t.id = r.transfer_id
        WHERE t.user_id = ? AND r.created_at > ?`,
    )
    .get(userId, now() - DAY_MS) as { total: number };
  return row.total;
}

export async function createTransfer(input: {
  userId: string;
  title: string;
  message: string | null;
  password: string | null;
  days: number;
  files: FileRow[];
  recipients: string[];
}): Promise<TransferRow> {
  const time = now();
  const transfer: TransferRow = {
    id: newId(),
    user_id: input.userId,
    token: newToken(),
    title: input.title,
    message: input.message,
    password_hash: input.password ? await hashPassword(input.password) : null,
    expires_at: time + input.days * DAY_MS,
    revoked_at: null,
    download_count: 0,
    last_download_at: null,
    created_at: time,
  };

  const database = db();
  database.transaction(() => {
    database
      .prepare(
        `INSERT INTO transfers (id, user_id, token, title, message, password_hash, expires_at, created_at)
         VALUES (@id, @user_id, @token, @title, @message, @password_hash, @expires_at, @created_at)`,
      )
      .run(transfer);
    const addFile = database.prepare(
      "INSERT INTO transfer_files (transfer_id, file_id, position) VALUES (?, ?, ?)",
    );
    input.files.forEach((file, position) => addFile.run(transfer.id, file.id, position));
    const addRecipient = database.prepare(
      `INSERT INTO transfer_recipients (id, transfer_id, email, status, created_at)
       VALUES (?, ?, ?, 'pending', ?)`,
    );
    for (const email of input.recipients) addRecipient.run(newId(), transfer.id, email, time);
  })();
  return transfer;
}

export function markRecipient(
  recipientId: string,
  status: RecipientStatus,
  error: string | null = null,
): void {
  db()
    .prepare("UPDATE transfer_recipients SET status = ?, error = ?, sent_at = ? WHERE id = ?")
    .run(status, error, status === "failed" ? null : now(), recipientId);
}

export function revokeTransfer(userId: string, transferId: string): boolean {
  const result = db()
    .prepare(
      "UPDATE transfers SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL",
    )
    .run(now(), transferId, userId);
  return result.changes > 0;
}

export function deleteTransfer(userId: string, transferId: string): boolean {
  const result = db()
    .prepare("DELETE FROM transfers WHERE id = ? AND user_id = ?")
    .run(transferId, userId);
  return result.changes > 0;
}

// ---------------------------------------------------------------------------
// Publieke kant: toegang via het geheime token in de deellink.
// ---------------------------------------------------------------------------

export type PublicTransfer = {
  transfer: TransferRow;
  senderName: string;
};

export function findByToken(token: string): PublicTransfer | null {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  const row = db()
    .prepare(
      `SELECT t.*, u.name AS sender_name
         FROM transfers t JOIN users u ON u.id = t.user_id
        WHERE t.token = ?`,
    )
    .get(token) as (TransferRow & { sender_name: string }) | undefined;
  if (!row) return null;
  const { sender_name: senderName, ...transfer } = row;
  return { transfer, senderName };
}

function unlockCookie(transferId: string): string {
  return `satchel_unlock_${transferId}`;
}

/** Of deze bezoeker het wachtwoord van de verzending al heeft ingevoerd. */
export async function isUnlocked(transfer: TransferRow): Promise<boolean> {
  if (!transfer.password_hash) return true;
  const grant = (await cookies()).get(unlockCookie(transfer.id))?.value;
  if (!grant) return false;
  const row = db()
    .prepare(
      "SELECT 1 FROM transfer_unlocks WHERE token_hash = ? AND transfer_id = ? AND expires_at > ?",
    )
    .get(sha256(grant), transfer.id, now());
  return row !== undefined;
}

/** Controleert het wachtwoord en onthoudt de toegang in een cookie voor deze verzending. */
export async function unlock(transfer: TransferRow, password: string): Promise<boolean> {
  if (!transfer.password_hash) return true;
  if (!(await verifyPassword(password, transfer.password_hash))) return false;

  const grant = newToken();
  const time = now();
  db().prepare("DELETE FROM transfer_unlocks WHERE expires_at < ?").run(time);
  db()
    .prepare("INSERT INTO transfer_unlocks (token_hash, transfer_id, expires_at) VALUES (?, ?, ?)")
    .run(sha256(grant), transfer.id, time + UNLOCK_MS);

  (await cookies()).set(unlockCookie(transfer.id), grant, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.secureCookies,
    path: `/t/${transfer.token}`,
    maxAge: UNLOCK_MS / 1000,
  });
  return true;
}

export function recordDownload(transferId: string): void {
  db()
    .prepare(
      "UPDATE transfers SET download_count = download_count + 1, last_download_at = ? WHERE id = ?",
    )
    .run(now(), transferId);
}

/** Basisadres voor deellinks: de ingestelde APP_URL, anders het adres van dit verzoek. */
export function shareUrl(token: string, requestOrigin: string | null): string {
  const base = config.appUrl ?? requestOrigin ?? "";
  return `${base}/t/${token}`;
}
