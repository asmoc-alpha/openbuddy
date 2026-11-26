/**
 * Read-only access to the shared openmemory database.
 *
 * The database file (`~/.openmemory/memory.db`, WAL) is written by the Python side and
 * read by both hosts. This module is the TypeScript side's only door to it, and it is
 * deliberately **read-only**: no `CREATE TABLE`, no migration, no write of any kind.
 *
 * Why read-only (this is the load-bearing decision)
 * ================================================
 * The knowledge layer has one implementation of conflict adjudication, extraction and
 * promotion, and it is in Python (`layer_knowledge.py`, `extract/`, `promote.py`). A
 * second implementation in TypeScript would not stay identical — float comparisons,
 * iteration order, timestamp handling all drift eventually. A memory system whose two
 * hosts disagree about the value of a key is worse than no memory system: the user has
 * no way to notice.
 *
 * So when the schema version does not match, we **refuse to guess**: `SchemaMismatch`
 * tells the caller the expected and the found version. Silently reading a newer schema
 * would return plausible-looking wrong data — the exact failure mode this whole design
 * is trying to make impossible.
 *
 * `node:sqlite` is still flagged experimental in Node 24 and prints an
 * ExperimentalWarning on first import. That warning is honest and load-bearing (the API
 * may change), so it is not suppressed here; a dependency on `better-sqlite3` would buy
 * quiet at the cost of a native build that has to match two hosts and their ABIs.
 */

import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import { SCHEMA_VERSION } from "./schema";

/** Column values as returned by `node:sqlite`. */
export type SqlValue = null | number | bigint | string | Uint8Array;

/** Environment variable that overrides the database location (mirrors `db.ENV_DB`). */
export const ENV_DB = "OPENMEMORY_DB";

/** Default location: next to `~/.openx` and `.openbuddy`, never inside a project. */
export function defaultMemoryDbPath(): string {
  const override = process.env[ENV_DB]?.trim();
  if (override) return path.resolve(override.replace(/^~(?=$|[/\\])/, os.homedir()));
  return path.join(os.homedir(), ".openmemory", "memory.db");
}

/** The database file is not there (nobody ran `openmemory init`). */
export class MemoryUnavailableError extends Error {
  constructor(dbPath: string) {
    super(
      `openmemory database not found at ${dbPath}; run \`openmemory init\` (or set ${ENV_DB})`,
    );
    this.name = "MemoryUnavailableError";
  }
}

/**
 * The file exists but was written for a different schema version.
 *
 * Message shape mirrors `db.SchemaVersionError` so a log from either host reads the
 * same way.
 */
export class MemorySchemaMismatchError extends Error {
  readonly expected: number;
  readonly actual: number;
  readonly dbPath: string;

  constructor(expected: number, actual: number, dbPath: string) {
    super(
      `openmemory schema mismatch at ${dbPath}: expected v${expected}, found v${actual}. ` +
        "Either the database was written by a newer openmemory, or it is not an " +
        "openmemory database. Refusing to guess a migration.",
    );
    this.name = "MemorySchemaMismatchError";
    this.expected = expected;
    this.actual = actual;
    this.dbPath = dbPath;
  }
}

/** Options for `openMemoryDb`. */
export interface OpenMemoryDbOptions {
  /** Database path; defaults to `defaultMemoryDbPath()`. */
  readonly dbPath?: string;
  /** Accept a different schema version (tests that intentionally build an old db). */
  readonly allowSchemaMismatch?: boolean;
}

/** A prepared-statement handle, narrowed to what this package uses. */
export interface Statement {
  all(...params: SqlValue[]): unknown[];
  get(...params: SqlValue[]): unknown;
}

/**
 * A live read-only connection.
 *
 * There is no cache. Python caches hot keys and invalidates them via `meta.
 * knowledge_epoch` (a write every ~0.5s check would otherwise cost); here the caller is
 * an interactive panel that reads a handful of rows per render, so a `PRIMARY KEY`
 * lookup is already microseconds. If this ever becomes a per-turn hot path, the cache
 * must be invalidated by that same epoch counter — do not invent a second signal.
 */
export class MemoryDb {
  readonly dbPath: string;
  private readonly connection: DatabaseSync;

  constructor(connection: DatabaseSync, dbPath: string) {
    this.connection = connection;
    this.dbPath = dbPath;
  }

  /** Value of `meta.schema_version` (0 when the file has no openmemory schema). */
  schemaVersion(): number {
    const exists = this.get("SELECT name FROM sqlite_master WHERE type='table' AND name='meta'");
    if (exists === undefined) return 0;
    const row = this.get("SELECT value FROM meta WHERE key = 'schema_version'");
    if (row === undefined) return 0;
    const value = toNumber(asColumn(row, "value"));
    return Number.isFinite(value) ? Math.trunc(value) : 0;
  }

  /** Monotonic counter bumped inside every write transaction (cache invalidation). */
  epoch(): number {
    const row = this.get("SELECT value FROM meta WHERE key = 'knowledge_epoch'");
    if (row === undefined) return 0;
    const value = toNumber(asColumn(row, "value"));
    return Number.isFinite(value) ? Math.trunc(value) : 0;
  }

  /** Row counts per table — same keys as `Database.stats()` in Python. */
  stats(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const table of ["event", "info", "info_term", "knowledge", "knowledge_history"]) {
      const row = this.get(`SELECT COUNT(*) AS n FROM ${table}`);
      out[table] = row === undefined ? 0 : toNumber(asColumn(row, "n"));
    }
    return out;
  }

  /** Prepare a statement (the connection caches compiled SQL; callers need not). */
  prepare(sql: string): Statement {
    const statement = this.connection.prepare(sql);
    return {
      all: (...params: SqlValue[]): unknown[] => statement.all(...params),
      get: (...params: SqlValue[]): unknown => statement.get(...params),
    };
  }

  /** First row, or `undefined`. */
  get(sql: string, ...params: SqlValue[]): Record<string, SqlValue> | undefined {
    return this.connection.prepare(sql).get(...params) as
      | Record<string, SqlValue>
      | undefined;
  }

  /** All rows. */
  all(sql: string, ...params: SqlValue[]): Record<string, SqlValue>[] {
    return this.connection.prepare(sql).all(...params) as Record<string, SqlValue>[];
  }

  close(): void {
    try {
      this.connection.close();
    } catch {
      // Closing an already-closed or crashed handle is not worth an exception: every
      // caller here is on a "best effort, never break the UI" path.
    }
  }
}

/**
 * Open the shared database read-only and verify the schema version.
 *
 * Throws `MemoryUnavailableError` when the file is missing and
 * `MemorySchemaMismatchError` when the version differs — both are *expected* states of
 * the world, so callers that can degrade (`loadKnowledgePrompt`) catch them.
 */
export function openMemoryDb(options: OpenMemoryDbOptions = {}): MemoryDb {
  const dbPath = options.dbPath ?? defaultMemoryDbPath();
  if (!existsSync(dbPath)) throw new MemoryUnavailableError(dbPath);

  const connection = new DatabaseSync(dbPath, { readOnly: true });
  const db = new MemoryDb(connection, dbPath);
  try {
    connection.exec("PRAGMA busy_timeout = 5000");
    if (!options.allowSchemaMismatch) {
      const expected = requireSchemaVersion();
      const actual = db.schemaVersion();
      if (actual !== expected) {
        throw new MemorySchemaMismatchError(expected, actual, dbPath);
      }
    }
  } catch (error) {
    db.close();
    throw error;
  }
  return db;
}

/** `openMemoryDb` that yields `null` instead of throwing (UI-friendly). */
export function tryOpenMemoryDb(options: OpenMemoryDbOptions = {}): MemoryDb | null {
  try {
    return openMemoryDb(options);
  } catch {
    return null;
  }
}

/**
 * Expected schema version.
 *
 * Kept as a function so the module reads top-to-bottom ("what version do we expect?"
 * next to "what do we do when it differs") without an import-cycle worry: `schema.ts`
 * imports nothing.
 */
function requireSchemaVersion(): number {
  return SCHEMA_VERSION;
}

/** Read a column from a row, tolerating the driver's `undefined` for missing rows. */
export function asColumn(row: Record<string, SqlValue>, column: string): SqlValue {
  return row[column] ?? null;
}

/** Normalise a driver value to a number (INTEGER may arrive as `bigint`). */
export function toNumber(value: SqlValue | undefined): number {
  if (typeof value === "number") return value;
  if (typeof value === "bigint") return Number(value);
  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

/** Normalise a driver value to a string (`null` becomes `""`, as Python's `or ""`). */
export function toText(value: SqlValue | undefined): string {
  if (typeof value === "string") return value;
  if (value === null || value === undefined) return "";
  if (typeof value === "bigint") return value.toString();
  if (typeof value === "number") return String(value);
  return "";
}
