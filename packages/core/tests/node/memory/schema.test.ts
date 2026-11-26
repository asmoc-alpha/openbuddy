import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import { afterEach, describe, expect, it } from "vitest";

import {
  MemorySchemaMismatchError,
  MemoryUnavailableError,
  MIGRATIONS,
  SCHEMA_V1_SQL,
  SCHEMA_V2_SQL,
  SCHEMA_VERSION,
  defaultMemoryDbPath,
  openMemoryDb,
  tryOpenMemoryDb,
} from "@openbuddy/core/node";

const temporaryDirectories: string[] = [];

function tempDbPath(): string {
  const directory = mkdtempSync(path.join(tmpdir(), "openbuddy-schema-"));
  temporaryDirectories.push(directory);
  return path.join(directory, "memory.db");
}

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

function build(dbPath: string, options: { stampVersion?: boolean } = {}): void {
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

describe("schema.ts", () => {
  it("declares one migration per Python schema file", () => {
    expect(MIGRATIONS).toHaveLength(SCHEMA_VERSION);
    expect(MIGRATIONS[0]).toBe(SCHEMA_V1_SQL);
    expect(MIGRATIONS[1]).toBe(SCHEMA_V2_SQL);
  });

  it("creates every table the read path needs", () => {
    const dbPath = tempDbPath();
    build(dbPath);

    const db = openMemoryDb({ dbPath });
    try {
      const rows = db.all("SELECT name FROM sqlite_master WHERE type = 'table'");
      const tables = rows.map((row) => String(row["name"]));
      expect(tables).toEqual(
        expect.arrayContaining([
          "meta",
          "event",
          "info",
          "info_source",
          "info_term",
          "knowledge",
          "knowledge_history",
          "cursor",
        ]),
      );
      expect(db.schemaVersion()).toBe(SCHEMA_VERSION);
    } finally {
      db.close();
    }
  });

  it("installs both append-only guards on the event table", () => {
    const dbPath = tempDbPath();
    build(dbPath);

    const db = openMemoryDb({ dbPath });
    try {
      const triggers = db
        .all("SELECT name FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'event'")
        .map((row) => String(row["name"]))
        .sort();
      expect(triggers).toEqual(["event_no_delete", "event_no_update"]);
    } finally {
      db.close();
    }
  });

  /**
   * The point of writing the guard as a trigger rather than as "we simply never issue an
   * UPDATE": the database refuses, whoever the driver is and whatever language wrote it.
   * This is the TypeScript side's proof that the promise travels with the file.
   *
   * The seed row is inserted through a plain writable handle on purpose — the module
   * under test exposes no write path at all, which is the other half of the design.
   */
  it("refuses to rewrite or delete L0 rows", () => {
    const dbPath = tempDbPath();
    build(dbPath);

    const writer = new DatabaseSync(dbPath);
    try {
      writer
        .prepare(
          "INSERT INTO event (id, source, source_id, ts, kind, actor, session, project, " +
            "text, payload, ingested_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .run(
          "event-1",
          "manual",
          "s1",
          1_700_000_000,
          "message",
          "user",
          "sess",
          "",
          "original",
          null,
          1_700_000_001,
        );

      expect(() => writer.exec("UPDATE event SET text = 'rewritten' WHERE id = 'event-1'")).toThrow(
        /append-only/,
      );
      expect(() => writer.exec("DELETE FROM event WHERE id = 'event-1'")).toThrow(/append-only/);

      const row = writer.prepare("SELECT text FROM event WHERE id = 'event-1'").get() as
        | { text: string }
        | undefined;
      expect(row?.text).toBe("original");
    } finally {
      writer.close();
    }
  });

  it("exposes no write path through this package", () => {
    const dbPath = tempDbPath();
    build(dbPath);

    const db = openMemoryDb({ dbPath });
    try {
      // Read-only is not a convention here, it is the connection mode: even a valid
      // statement must be refused by SQLite itself.
      expect(() =>
        db
          .prepare("INSERT INTO knowledge (scope, key, value, kind, confidence, version, " +
            "info_id, source, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
          .all("global", "sys.fact.x", "v", "fact", 0.9, 1, "", "user", 0, 0),
      ).toThrow(/readonly/i);
    } finally {
      db.close();
    }
  });
});

describe("openMemoryDb", () => {
  it("reports a missing database instead of creating one", () => {
    const dbPath = tempDbPath();
    expect(() => openMemoryDb({ dbPath })).toThrow(MemoryUnavailableError);
    expect(tryOpenMemoryDb({ dbPath })).toBeNull();
  });

  /**
   * The load-bearing refusal: a version mismatch must not be papered over by reading the
   * tables anyway, because plausible-looking wrong data is the one failure mode no test
   * downstream can detect.
   */
  it("refuses a schema version it does not know", () => {
    const dbPath = tempDbPath();
    build(dbPath, { stampVersion: false });

    expect(() => openMemoryDb({ dbPath })).toThrow(MemorySchemaMismatchError);
    try {
      openMemoryDb({ dbPath });
    } catch (error) {
      expect(error).toBeInstanceOf(MemorySchemaMismatchError);
      const mismatch = error as MemorySchemaMismatchError;
      expect(mismatch.expected).toBe(SCHEMA_VERSION);
      expect(mismatch.actual).toBe(0);
      expect(mismatch.message).toMatch(/Refusing to guess a migration/);
    }
    expect(tryOpenMemoryDb({ dbPath })).toBeNull();
  });

  it("resolves the default path outside any project", () => {
    expect(defaultMemoryDbPath()).toMatch(/\.openmemory[/\\]memory\.db$/);
  });

  it("counts the same tables as the Python side", () => {
    const dbPath = tempDbPath();
    build(dbPath);

    const db = openMemoryDb({ dbPath });
    try {
      expect(Object.keys(db.stats()).sort()).toEqual([
        "event",
        "info",
        "info_term",
        "knowledge",
        "knowledge_history",
      ]);
      expect(db.stats()["knowledge"]).toBe(0);
      expect(db.epoch()).toBe(0);
    } finally {
      db.close();
    }
  });
});
