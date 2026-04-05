import { drizzle as drizzleSQLite } from "drizzle-orm/better-sqlite3";
import { drizzle as drizzlePG } from "drizzle-orm/node-postgres";
import Database from "better-sqlite3";
import { Pool } from "pg";
import * as sqliteSchema from "./schema-sqlite.js";
import * as pgSchema from "./schema-pg.js";

export type SqliteDb = ReturnType<typeof drizzleSQLite<typeof sqliteSchema>>;
export type PgDb = ReturnType<typeof drizzlePG<typeof pgSchema>>;
export type DbEngine = "sqlite" | "postgres";

export type DbResult =
  | { db: SqliteDb; engine: "sqlite" }
  | { db: PgDb; engine: "postgres" };

export function createDb(): DbResult {
  const databaseUrl = process.env["DATABASE_URL"];

  if (databaseUrl?.startsWith("postgres")) {
    const pool = new Pool({ connectionString: databaseUrl });
    const db = drizzlePG(pool, { schema: pgSchema });
    return { db, engine: "postgres" };
  }

  const dbPath = process.env["DB_PATH"] ?? "./agent-state.db";
  const sqlite = new Database(dbPath);

  // Enable WAL mode for safe concurrent reads
  sqlite.pragma("journal_mode = WAL");

  const db = drizzleSQLite(sqlite, { schema: sqliteSchema });
  return { db, engine: "sqlite" };
}

/**
 * Initialize database tables for SQLite (PostgreSQL tables are created via migrations/drizzle-kit).
 * Call once at server startup in SQLite mode.
 */
export function initSqliteTables(db: SqliteDb): void {
  const sqlite = (db as unknown as { session: { client: Database.Database } }).session.client;

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS projects (
      project_id  TEXT PRIMARY KEY,
      name        TEXT NOT NULL,
      description TEXT,
      repo_path   TEXT,
      created_at  TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS project_context (
      project_id  TEXT NOT NULL,
      key         TEXT NOT NULL,
      value       TEXT NOT NULL,
      updated_by  TEXT,
      updated_at  TEXT DEFAULT CURRENT_TIMESTAMP,
      version     INTEGER DEFAULT 1,
      PRIMARY KEY (project_id, key)
    );

    CREATE TABLE IF NOT EXISTS context_history (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id  TEXT NOT NULL,
      key         TEXT,
      old_value   TEXT,
      updated_by  TEXT,
      changed_at  TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS handoffs (
      task_id     TEXT NOT NULL,
      project_id  TEXT NOT NULL,
      agent       TEXT,
      phase       TEXT,
      completed   TEXT DEFAULT '[]',
      pending     TEXT DEFAULT '[]',
      decisions   TEXT DEFAULT '[]',
      files       TEXT DEFAULT '[]',
      blockers    TEXT,
      next_steps  TEXT,
      git_sha     TEXT,
      updated_at  TEXT DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (task_id, project_id)
    );
  `);
}
