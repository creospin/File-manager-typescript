import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import fs from 'fs';
import { DB_PATH, STORAGE_ROOT } from '../config/constants.ts';
import * as schema from './schema.ts';

fs.mkdirSync(STORAGE_ROOT, { recursive: true });

export const sqlite = new Database(DB_PATH);
sqlite.pragma('journal_mode = WAL');
sqlite.pragma('foreign_keys = ON');
sqlite.pragma('busy_timeout = 5000');

export function initializeDatabase(): void {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS folders (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      parent_id TEXT REFERENCES folders(id) ON DELETE CASCADE,
      workspace_id TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      deleted_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_folders_workspace_parent_deleted
      ON folders(workspace_id, parent_id, deleted_at);
    CREATE INDEX IF NOT EXISTS idx_folders_deleted
      ON folders(workspace_id, deleted_at);

    CREATE TABLE IF NOT EXISTS files (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      storage_key TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      extension TEXT NOT NULL,
      size INTEGER NOT NULL,
      parent_id TEXT REFERENCES folders(id) ON DELETE CASCADE,
      workspace_id TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      deleted_at INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_files_storage_key
      ON files(storage_key);
    CREATE INDEX IF NOT EXISTS idx_files_workspace_parent_deleted
      ON files(workspace_id, parent_id, deleted_at);
    CREATE INDEX IF NOT EXISTS idx_files_deleted
      ON files(workspace_id, deleted_at);

    CREATE TABLE IF NOT EXISTS shares (
      id TEXT PRIMARY KEY,
      resource_type TEXT NOT NULL,
      resource_id TEXT NOT NULL,
      token TEXT NOT NULL,
      permission TEXT NOT NULL,
      workspace_id TEXT NOT NULL,
      expires_at INTEGER,
      created_at INTEGER NOT NULL,
      revoked_at INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_shares_token
      ON shares(token);
    CREATE INDEX IF NOT EXISTS idx_shares_resource
      ON shares(workspace_id, resource_type, resource_id);

    CREATE TABLE IF NOT EXISTS favorites (
      id TEXT PRIMARY KEY,
      resource_type TEXT NOT NULL,
      resource_id TEXT NOT NULL,
      workspace_id TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_favorites_unique
      ON favorites(workspace_id, resource_type, resource_id);

    CREATE TABLE IF NOT EXISTS activity_logs (
      id TEXT PRIMARY KEY,
      action TEXT NOT NULL,
      resource_type TEXT NOT NULL,
      resource_id TEXT NOT NULL,
      resource_name TEXT NOT NULL,
      workspace_id TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_activity_workspace_created
      ON activity_logs(workspace_id, created_at);
  `);
}

initializeDatabase();

export const db = drizzle(sqlite, { schema });
