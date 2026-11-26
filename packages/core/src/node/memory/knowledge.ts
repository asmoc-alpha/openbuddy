/**
 * The L2/L1 read path — `knowledge` rows by key, and `info` rows by inverted index.
 *
 * Mirror of `openmemory/src/openmemory/layer_knowledge.py` (`get` / `get_many` /
 * `prefix` / `list` / `history` / `count`) and `layer_info.py::search`. SQL is kept
 * clause-for-clause identical: same predicates, same ORDER BY, same LIMIT semantics.
 * That is not pedantry — `openmemory/tests/fixtures/seed.json` states the expected
 * output of every one of these calls, and both hosts must reproduce it exactly.
 *
 * Read-only. `put` / `forget` / ingestion live in Python, and only there: a second
 * implementation of conflict adjudication would eventually disagree with the first.
 */

import { asColumn, toNumber, toText, type MemoryDb, type SqlValue } from "./db";
import { GLOBAL, projectScope, validateKey } from "./keys";
import { queryTerms } from "./tokens";

/** One row of `knowledge`: a fact addressed by `(scope, key)`. */
export interface KnowledgeValue {
  readonly scope: string;
  readonly key: string;
  readonly value: string;
  readonly kind: string;
  readonly confidence: number;
  /** Monotonically increasing revision number of `(scope, key)`. */
  readonly version: number;
  /** The L1 row it was promoted from (`""` when it came from a direct user statement). */
  readonly infoId: string;
  /** `user` | `agent` | `observed` — the authority axis of conflict resolution. */
  readonly source: string;
  readonly createdAt: number;
  readonly updatedAt: number;
}

/** One row of `info`: a structured, citable record derived from L0 events. */
export interface InfoRecord {
  readonly id: string;
  readonly kind: string;
  readonly project: string;
  readonly session: string;
  readonly title: string;
  readonly body: string;
  readonly tags: readonly string[];
  readonly confidence: number;
  readonly createdAt: number;
  readonly updatedAt: number;
}

/** One superseded value of a key (`knowledge_history`). */
export interface HistoryEntry {
  readonly version: number;
  readonly value: string;
  readonly infoId: string;
  readonly retiredAt: number;
  readonly retiredReason: string;
}

/** An L1 search hit: `score` is the number of distinct query terms it matched. */
export interface SearchHit {
  readonly score: number;
  readonly info: InfoRecord;
}

/** Scope resolution options shared by every read. */
export interface ScopeOptions {
  /** Explicit scope; when set, only that scope is consulted (no global fallback). */
  readonly scope?: string;
}

/**
 * Reads knowledge and information out of the shared database.
 *
 * Scope resolution follows Python exactly: an explicit `scope` is used alone;
 * otherwise the workspace's project scope is tried first, then `global`. That order is
 * the whole point of project scoping — a project-specific fact wins over a general one,
 * and a general one is still visible when the project has nothing to say.
 */
export class KnowledgeReader {
  private readonly db: MemoryDb;
  private readonly projectScope: string | null;

  constructor(db: MemoryDb, options: { workspace?: string; scope?: string } = {}) {
    this.db = db;
    this.projectScope = options.scope ?? (options.workspace ? projectScope(options.workspace) : null);
  }

  /** The project scope this reader defaults to (`null` when constructed scope-less). */
  get scope(): string | null {
    return this.projectScope;
  }

  /** Scopes consulted by a default (no explicit scope) read, in priority order. */
  scopes(scope?: string): string[] {
    if (scope) return [scope];
    if (this.projectScope) return [this.projectScope, GLOBAL];
    return [GLOBAL];
  }

  /**
   * Look a key up. `undefined` means "we know nothing about it", not "it is empty".
   *
   * Throws `InvalidKeyError` for a malformed key: the caller must learn the grammar,
   * not receive an empty answer that hides the mistake.
   */
  get(key: string, options: ScopeOptions = {}): KnowledgeValue | undefined {
    validateKey(key);
    for (const scope of this.scopes(options.scope)) {
      const row = this.db.get("SELECT * FROM knowledge WHERE scope = ? AND key = ?", scope, key);
      if (row !== undefined) return toKnowledgeValue(row);
    }
    return undefined;
  }

  /** Batch lookup: one `IN` query per scope, missing keys simply absent from the map. */
  getMany(keys: readonly string[], options: ScopeOptions = {}): Map<string, KnowledgeValue> {
    const wanted = keys.map((key) => validateKey(key));
    const found = new Map<string, KnowledgeValue>();
    if (wanted.length === 0) return found;

    for (const scope of this.scopes(options.scope)) {
      const missing = wanted.filter((key) => !found.has(key));
      if (missing.length === 0) break;
      const placeholders = missing.map(() => "?").join(",");
      const rows = this.db.all(
        `SELECT * FROM knowledge WHERE scope = ? AND key IN (${placeholders})`,
        scope,
        ...missing,
      );
      for (const row of rows) {
        const value = toKnowledgeValue(row);
        found.set(value.key, value);
      }
    }
    return found;
  }

  /**
   * Enumerate keys by prefix (O(log n + k) — **not** O(1)).
   *
   * A range query on `PRIMARY KEY (scope, key)`, not `LIKE 'prefix%'`: SQLite only
   * optimises LIKE prefixes when `case_sensitive_like` (or ICU) is enabled, which is
   * off by default, so the LIKE form degrades to a full scan — measured at ~5ms on
   * 100k rows, i.e. O(n) instead of O(log n + k). `tests/test_o1.py` guards the Python
   * side with EXPLAIN; this copy must not regress either.
   *
   * The upper bound is the highest code point: key characters are restricted to
   * `[a-z0-9_:-.]`, so every legal suffix sorts below it, and the comparison is literal
   * (no `%` / `_` escaping needed).
   */
  prefix(prefix: string, options: ScopeOptions & { limit?: number } = {}): KnowledgeValue[] {
    const scope = options.scope ?? this.projectScope ?? GLOBAL;
    const rows = this.db.all(
      "SELECT * FROM knowledge WHERE scope = ? AND key >= ? AND key < ? ORDER BY key LIMIT ?",
      scope,
      prefix,
      `${prefix}\u{10ffff}`,
      Math.trunc(options.limit ?? 100),
    );
    return rows.map(toKnowledgeValue);
  }

  /** All keys in a scope (optionally one kind), ordered by `(kind, key)`. */
  list(options: ScopeOptions & { kind?: string; limit?: number } = {}): KnowledgeValue[] {
    const scope = options.scope ?? this.projectScope ?? GLOBAL;
    if (options.kind) {
      return this.db
        .all(
          "SELECT * FROM knowledge WHERE scope = ? AND kind = ? ORDER BY kind, key LIMIT ?",
          scope,
          options.kind,
          Math.trunc(options.limit ?? 200),
        )
        .map(toKnowledgeValue);
    }
    return this.db
      .all(
        "SELECT * FROM knowledge WHERE scope = ? ORDER BY kind, key LIMIT ?",
        scope,
        Math.trunc(options.limit ?? 200),
      )
      .map(toKnowledgeValue);
  }

  /** Superseded values of a key, newest first. */
  history(key: string, options: ScopeOptions = {}): HistoryEntry[] {
    validateKey(key);
    const scope = options.scope ?? this.projectScope ?? GLOBAL;
    return this.db
      .all(
        "SELECT version, value, info_id, retired_at, retired_reason FROM knowledge_history " +
          "WHERE scope = ? AND key = ? ORDER BY version DESC",
        scope,
        key,
      )
      .map((row) => ({
        version: Math.trunc(toNumber(asColumn(row, "version"))),
        value: toText(asColumn(row, "value")),
        infoId: toText(asColumn(row, "info_id")),
        retiredAt: toNumber(asColumn(row, "retired_at")),
        retiredReason: toText(asColumn(row, "retired_reason")),
      }));
  }

  /** Number of knowledge rows in a scope. */
  count(options: ScopeOptions = {}): number {
    const scope = options.scope ?? this.projectScope ?? GLOBAL;
    const row = this.db.get("SELECT COUNT(*) AS n FROM knowledge WHERE scope = ?", scope);
    return row === undefined ? 0 : Math.trunc(toNumber(asColumn(row, "n")));
  }

  /** Catalog kinds that exist in the current project scope (for a hint line). */
  kinds(options: ScopeOptions = {}): string[] {
    const seen: string[] = [];
    for (const value of this.list({ ...options, limit: 10_000 })) {
      if (!seen.includes(value.kind)) seen.push(value.kind);
    }
    return seen;
  }

  /**
   * Inverted-index search over L1 (`layer_info.py::search`).
   *
   * Score is the number of distinct query terms matched, then recency. Deliberately
   * naive: this is the fallback path for "I don't know the key", and making it clever
   * would tempt callers away from the O(1) path that actually makes the system fast.
   */
  searchInfo(
    query: string,
    options: { limit?: number; project?: string; kind?: string } = {},
  ): SearchHit[] {
    const terms = queryTerms(query);
    if (terms.length === 0) return [];

    const placeholders = terms.map(() => "?").join(",");
    const clauses = [
      "SELECT i.*, COUNT(DISTINCT t.term) AS hits FROM info_term t",
      "JOIN info i ON i.id = t.info_id",
      `WHERE t.term IN (${placeholders})`,
    ];
    const params: SqlValue[] = [...terms];
    if (options.project) {
      clauses.push("AND (i.project = ? OR i.project = '')");
      params.push(options.project);
    }
    if (options.kind) {
      clauses.push("AND i.kind = ?");
      params.push(options.kind);
    }
    clauses.push("GROUP BY i.id ORDER BY hits DESC, i.updated_at DESC LIMIT ?");
    params.push(Math.trunc(options.limit ?? 10));

    return this.db.all(clauses.join(" "), ...params).map((row) => ({
      score: toNumber(asColumn(row, "hits")),
      info: toInfoRecord(row),
    }));
  }
}

/** Default number of rows rendered into a prompt fragment. */
export const DEFAULT_PROMPT_LIMIT = 200;

function toKnowledgeValue(row: Record<string, SqlValue>): KnowledgeValue {
  return {
    scope: toText(asColumn(row, "scope")),
    key: toText(asColumn(row, "key")),
    value: toText(asColumn(row, "value")),
    kind: toText(asColumn(row, "kind")),
    confidence: toNumber(asColumn(row, "confidence")),
    version: Math.trunc(toNumber(asColumn(row, "version"))),
    infoId: toText(asColumn(row, "info_id")),
    source: toText(asColumn(row, "source")),
    createdAt: toNumber(asColumn(row, "created_at")),
    updatedAt: toNumber(asColumn(row, "updated_at")),
  };
}

function toInfoRecord(row: Record<string, SqlValue>): InfoRecord {
  const rawTags = toText(asColumn(row, "tags"));
  let tags: string[] = [];
  try {
    const parsed: unknown = JSON.parse(rawTags || "[]");
    if (Array.isArray(parsed)) tags = parsed.filter((tag): tag is string => typeof tag === "string");
  } catch {
    tags = [];
  }
  return {
    id: toText(asColumn(row, "id")),
    kind: toText(asColumn(row, "kind")),
    project: toText(asColumn(row, "project")),
    session: toText(asColumn(row, "session")),
    title: toText(asColumn(row, "title")),
    body: toText(asColumn(row, "body")),
    tags,
    confidence: toNumber(asColumn(row, "confidence")),
    createdAt: toNumber(asColumn(row, "created_at")),
    updatedAt: toNumber(asColumn(row, "updated_at")),
  };
}
