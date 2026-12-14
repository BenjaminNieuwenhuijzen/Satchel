import "server-only";
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { config } from "./config";

/**
 * Migraties worden op volgorde uitgevoerd; `PRAGMA user_version` houdt bij
 * welke al zijn toegepast. Voeg nieuwe stappen achteraan toe en wijzig
 * bestaande stappen nooit.
 */
const MIGRATIONS: string[] = [
  `
  CREATE TABLE users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    plan TEXT NOT NULL DEFAULT 'free',
    created_at INTEGER NOT NULL
  );

  CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );
  CREATE INDEX sessions_user ON sessions(user_id);

  CREATE TABLE files (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    ext TEXT NOT NULL,
    size INTEGER NOT NULL,
    origin TEXT NOT NULL DEFAULT 'upload',
    created_at INTEGER NOT NULL
  );
  CREATE INDEX files_user ON files(user_id, created_at);

  CREATE TABLE conversions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    source_file_id TEXT REFERENCES files(id) ON DELETE SET NULL,
    source_name TEXT NOT NULL,
    target TEXT NOT NULL,
    status TEXT NOT NULL,
    error TEXT,
    output_file_id TEXT REFERENCES files(id) ON DELETE SET NULL,
    created_at INTEGER NOT NULL,
    started_at INTEGER,
    finished_at INTEGER,
    dismissed_at INTEGER
  );
  CREATE INDEX conversions_user ON conversions(user_id, created_at);
  CREATE INDEX conversions_status ON conversions(status, created_at);

  CREATE TABLE transfers (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    message TEXT,
    password_hash TEXT,
    expires_at INTEGER NOT NULL,
    revoked_at INTEGER,
    download_count INTEGER NOT NULL DEFAULT 0,
    last_download_at INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX transfers_user ON transfers(user_id, created_at);

  CREATE TABLE transfer_files (
    transfer_id TEXT NOT NULL REFERENCES transfers(id) ON DELETE CASCADE,
    file_id TEXT NOT NULL REFERENCES files(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    PRIMARY KEY (transfer_id, file_id)
  );
  CREATE INDEX transfer_files_file ON transfer_files(file_id);

  CREATE TABLE transfer_recipients (
    id TEXT PRIMARY KEY,
    transfer_id TEXT NOT NULL REFERENCES transfers(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    status TEXT NOT NULL,
    error TEXT,
    created_at INTEGER NOT NULL,
    sent_at INTEGER
  );
  CREATE INDEX transfer_recipients_transfer ON transfer_recipients(transfer_id);

  CREATE TABLE transfer_unlocks (
    token_hash TEXT PRIMARY KEY,
    transfer_id TEXT NOT NULL REFERENCES transfers(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );
  `,
];

type Db = Database.Database;

const globalStore = globalThis as unknown as { __satchelDb?: Db };

function open(): Db {
  fs.mkdirSync(config.dataDir, { recursive: true });
  const db = new Database(path.join(config.dataDir, "satchel.db"));
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  db.pragma("synchronous = NORMAL");

  const current = db.pragma("user_version", { simple: true }) as number;
  for (let version = current; version < MIGRATIONS.length; version++) {
    db.transaction(() => {
      db.exec(MIGRATIONS[version]);
      db.pragma(`user_version = ${version + 1}`);
    })();
  }
  return db;
}

/** Eén gedeelde verbinding per proces (ook over hot reloads heen). */
export function db(): Db {
  return (globalStore.__satchelDb ??= open());
}

export function now(): number {
  return Date.now();
}
