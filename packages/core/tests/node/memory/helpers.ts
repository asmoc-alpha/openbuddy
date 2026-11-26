import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import { MIGRATIONS, SCHEMA_VERSION } from "@openbuddy/core/node";

/**
 * Where the cross-language contract lives.
 *
 * The fixture is generated and owned by the Python package (`scripts/make_seed.py`),
 * because the read path being mirrored is the Python one. Both sides insert the same
 * fully materialised rows and assert the same expected outputs, which is the only way
 * to keep two independent implementations honest without sharing code.
 *
 * Resolved from the repo root (vitest runs with `process.cwd()` == checkout root).
 * Deliberately **skipped**, not failed, when the sibling checkout is missing: this
 * package must typecheck and test on its own.
 */
export const SEED_PATH = path.resolve(
  process.cwd(),
  "../openmemory/tests/fixtures/seed.json",
);

/** Whether the openmemory checkout is available next to this one. */
export const hasSharedFixture = existsSync(SEED_PATH);

/** A cell as stored in the fixture (SQLite scalars only). */
export type SeedCell = string | number | null;

/** One row of the shared fixture, columns in schema order. */
export type SeedRow = SeedCell[];

/** The shared fixture, as written by `scripts/make_seed.py`. */
export interface SharedSeed {
  readonly scope_placeholder: string;
  readonly project: string;
  readonly hash_cases: { workspace: string; hash: string }[];
  readonly token_cases: { text: string; tokens: string[]; query_terms: string[] }[];
  readonly rows: {
    readonly knowledge: SeedRow[];
    readonly knowledge_history: SeedRow[];
    readonly info: SeedRow[];
    readonly info_term: SeedRow[];
  };
  readonly expect: {
    readonly scope: string;
    readonly get: Record<string, string | null>;
    readonly list: string[];
    readonly list_kinds: string[];
    readonly prefix: Record<string, string[]>;
    readonly search: { query: string; results: { info_id: string; score: number }[] }[];
    readonly history: Record<
      string,
      { version: number; value: string; info_id: string; retired_at: number; retired_reason: string }[]
    >;
    readonly count: number;
    readonly prompt: string;
    readonly prompt_small_budget: string;
    readonly prompt_no_catalog: string;
    readonly prompt_too_small: string;
    readonly catalog_line: string;
    readonly stats: Record<string, number>;
  };
}

const temporaryDirectories: string[] = [];

/** A fresh temp directory, removed by `cleanupTempDirs`. */
export function tempDir(): string {
  const directory = mkdtempSync(path.join(tmpdir(), "openbuddy-memory-"));
  temporaryDirectories.push(directory);
  return directory;
}

/** Remove every directory handed out by `tempDir` (call from `afterEach`). */
export function cleanupTempDirs(): void {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
}

/** Parse the shared fixture (throws if it is missing — guard with `hasSharedFixture`). */
export function loadSeed(): SharedSeed {
  return JSON.parse(readFileSync(SEED_PATH, "utf8")) as SharedSeed;
}

/**
 * Create a database at `dbPath` and apply every migration literally.
 *
 * Uses `schema.ts` — the byte-for-byte mirror of `schema/*.sql` — so this also proves
 * the mirror is executable, not just textually equal.
 */
export function createDatabase(dbPath: string, options: { stampVersion?: boolean } = {}): void {
  const db = new DatabaseSync(dbPath);
  try {
    for (const migration of MIGRATIONS) db.exec(migration);
    if (options.stampVersion ?? true) {
      db.prepare("INSERT INTO meta (key, value) VALUES (?, ?)").run(
        "schema_version",
        String(SCHEMA_VERSION),
      );
    }
  } finally {
    db.close();
  }
}

/**
 * Insert the fixture's rows under `scope` (the `{{SCOPE}}` placeholder is replaced).
 *
 * Returns nothing: the caller then opens the file through `openMemoryDb` exactly like
 * production code does.
 */
export function materialise(seed: SharedSeed, scope: string, dbPath: string): void {
  createDatabase(dbPath);
  const substitute = (rows: SeedRow[]): SeedRow[] =>
    rows.map((row) =>
      row.map((cell) => (cell === seed.scope_placeholder ? scope : cell)),
    );

  const db = new DatabaseSync(dbPath);
  try {
    db.exec("BEGIN IMMEDIATE");
    insertMany(
      db,
      "INSERT INTO knowledge (scope, key, value, kind, confidence, version, info_id, source, " +
        "created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      substitute(seed.rows.knowledge),
    );
    insertMany(
      db,
      "INSERT INTO knowledge_history (scope, key, version, value, info_id, retired_at, " +
        "retired_reason) VALUES (?, ?, ?, ?, ?, ?, ?)",
      substitute(seed.rows.knowledge_history),
    );
    insertMany(
      db,
      "INSERT INTO info (id, kind, project, session, title, body, tags, confidence, " +
        "created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      seed.rows.info,
    );
    insertMany(db, "INSERT INTO info_term (term, info_id) VALUES (?, ?)", seed.rows.info_term);
    db.prepare("INSERT INTO meta (key, value) VALUES ('knowledge_epoch', '42')").run();
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  } finally {
    db.close();
  }
}

function insertMany(db: DatabaseSync, sql: string, rows: SeedRow[]): void {
  const statement = db.prepare(sql);
  for (const row of rows) statement.run(...row);
}
