/**
 * Key space: syntax, scope, and the public catalog.
 *
 * This is a mirror of `openmemory/src/openmemory/keys.py`. The two files must agree
 * digit for digit, because a key is the *interface* between the two hosts: if Python
 * writes `proj.test.command` and TypeScript looks up `proj.test.command`, they share a
 * fact; if either side is cleverer about normalising keys, they don't.
 *
 * Why keys are the most important thing here
 * =========================================
 * "Knowledge is O(1)" only holds if the caller can *guess the key*. Semantic search is
 * never O(1) — it is the fallback for "I don't know the key". So the grammar is tight
 * (lowercase, dotted, no spaces) and the catalog is public (it is rendered into the
 * system prompt by `inject.ts`), so a model has a real chance of asking the right
 * question the first time.
 */

import { createHash } from "node:crypto";
import { readlinkSync } from "node:fs";
import path from "node:path";

/** Scope for facts that are not project-specific. */
export const GLOBAL = "global";

/** Prefix of a project scope: `project:<16 hex of sha1(resolved workspace)>`. */
export const PROJECT_PREFIX = "project:";

/** Keys longer than this are rejected (see `validateKey`). */
export const MAX_KEY_LENGTH = 200;

/**
 * `^[a-z][a-z0-9_]*(?:\.[a-z0-9_:-]+){1,7}$` — 2 to 8 dotted segments, lowercase.
 *
 * Identical to `keys.KEY_RE` in Python. Do not "improve" one side alone.
 */
const KEY_RE = /^[a-z][a-z0-9_]*(?:\.[a-z0-9_:-]+){1,7}$/;

/** Symlink chains deeper than this are treated as a loop (Linux's ELOOP bound). */
const MAX_SYMLINK_DEPTH = 40;

/**
 * A key does not match the grammar.
 *
 * Deliberately an error rather than a silent normalisation: normalising means the
 * writer fixes the key and the reader has to guess what it was fixed *into*. Once
 * guessing fails, `get` misses, the caller falls back to search, and "O(1)" becomes a
 * marketing claim. The message therefore carries a positive example — an error you
 * cannot act on is just a wall.
 */
export class InvalidKeyError extends Error {
  constructor(key: string, reason: string) {
    super(`invalid key ${JSON.stringify(key)}: ${reason}`);
    this.name = "InvalidKeyError";
  }
}

/** Validate a key and return it unchanged; throws `InvalidKeyError` when invalid. */
export function validateKey(key: string): string {
  if (typeof key !== "string" || key.length === 0) {
    throw new InvalidKeyError(String(key), "key must be a non-empty string");
  }
  if ([...key].length > MAX_KEY_LENGTH) {
    throw new InvalidKeyError(key, `too long (${[...key].length} > ${MAX_KEY_LENGTH})`);
  }
  if (!KEY_RE.test(key)) {
    throw new InvalidKeyError(
      key,
      "expected lowercase dotted segments, e.g. 'proj.test.command' or 'user.pref.reply_language'",
    );
  }
  return key;
}

/** Non-throwing variant of `validateKey`, for hint paths and UI. */
export function isValidKey(key: string): boolean {
  try {
    validateKey(key);
    return true;
  } catch {
    return false;
  }
}

/**
 * Absolute path of a workspace, with symlinks resolved the way Python resolves them.
 *
 * Why this is not `path.resolve` + `realpathSync.native`
 * ====================================================
 * `projectHash` must produce the same 16 hex digits on both sides, or the two hosts
 * partition the same project into two scopes and stop sharing facts. Python's
 * `Path.resolve()` (strict=False) is `os.path.realpath`: it resolves symlinks
 * *component by component*, so **existing prefixes are resolved even when the leaf does
 * not exist**. Measured on macOS with a workspace that has not been created yet:
 *
 *     python -c "from pathlib import Path; print(Path('/var/x/T/abc/proj').resolve())"
 *     → /private/var/x/T/abc/proj        (/var is a symlink, leaf is missing)
 *     node -e "console.log(path.resolve('/var/x/T/abc/proj'))"
 *     → /var/x/T/abc/proj
 *
 * `realpathSync.native` on the full path throws ENOENT for that case, so "try native,
 * fall back to path.resolve" silently produces the second answer — a different hash
 * for the same project. Hence the manual component walk below: it mirrors
 * `posixpath._joinrealpath`, resolving links in the longest existing prefix and leaving
 * the non-existent suffix alone.
 */
export function resolveWorkspace(workspace: string): string {
  return realpathNonStrict(path.resolve(workspace));
}

/**
 * `os.path.realpath(strict=False)`: resolve each component, follow links, keep the
 * non-existent tail verbatim. Never throws — a missing path is a normal answer.
 */
function realpathNonStrict(absolute: string, depth = 0): string {
  const root = path.parse(absolute).root;
  let resolved = root.length > 0 ? root : path.sep;
  const queue = absolute
    .slice(resolved.length)
    .split(path.sep)
    .filter((part) => part !== "" && part !== ".");

  while (queue.length > 0) {
    const name = queue.shift() as string;
    if (name === "..") {
      // `resolved` is fully link-resolved at this point, so `..` applies to the real
      // parent — not to whatever the textual path implied.
      resolved = path.dirname(resolved);
      continue;
    }
    const candidate = path.join(resolved, name);
    let target: string;
    try {
      target = readlinkSync(candidate);
    } catch {
      // Not a symlink, or does not exist yet: keep the component as written. This is
      // what makes the missing-leaf case match Python.
      resolved = candidate;
      continue;
    }
    if (depth >= MAX_SYMLINK_DEPTH) return candidate;
    const linkTarget = path.isAbsolute(target)
      ? target
      : `${resolved}${path.sep}${target}`;
    // Resolve the link's target (which may itself contain links, and may contain `..`
    // that must be applied *after* the link is followed), then continue with the
    // remaining components of the original path.
    resolved = realpathNonStrict(linkTarget, depth + 1);
  }
  return resolved;
}

/**
 * Deterministic workspace fingerprint: `sha1(resolved path)` as 16 hex chars.
 *
 * Same algorithm as openx's `coding_memory._project_hash` and openmemory's
 * `keys.project_hash` — all three must agree, otherwise "the same project" means
 * different things in different subsystems.
 */
export function projectHash(workspace: string): string {
  return createHash("sha1").update(resolveWorkspace(workspace), "utf8").digest("hex").slice(0, 16);
}

/** `project:<hash>` — the scope a project-scoped row lives under. */
export function projectScope(workspace: string): string {
  return `${PROJECT_PREFIX}${projectHash(workspace)}`;
}

/** One row of the public key catalog. */
export interface KeyCatalogEntry {
  /** Value stored in `knowledge.kind`. */
  readonly kind: string;
  /** Template shown to the model, e.g. `proj.{build,test,lint,run}.command`. */
  readonly template: string;
  /** A concrete key a model can copy. */
  readonly example: string;
  /** When to use this namespace. */
  readonly description: string;
}

/**
 * The published catalog: the only namespaces a model is expected to guess.
 *
 * An **array**, not an object keyed by kind — iteration order is part of the contract
 * (it is rendered into the prompt) and JavaScript object key order is not reliable for
 * every key shape, while Python's dict order is insertion order. Same order as
 * `keys.CATALOG`.
 */
export const CATALOG: readonly KeyCatalogEntry[] = [
  {
    kind: "command",
    template: "proj.{build,test,lint,run}.command",
    example: "proj.test.command",
    description: "how this project is built / tested / linted (observed tool calls count)",
  },
  {
    kind: "convention",
    template: "convention.{naming,indent,import}.{lang}",
    example: "convention.naming.python",
    description: "code conventions: naming style, indentation, import order",
  },
  {
    kind: "preference",
    template: "user.pref.{slug}",
    example: "user.pref.reply_language",
    description: "user preferences: language, verbosity, tools, theme, density…",
  },
  {
    kind: "decision",
    template: "decision.{topic}.{choice,rationale}",
    example: "decision.cache.rationale",
    description: "technical choices and their rationale (why A and not B)",
  },
  {
    kind: "dependency",
    template: "dep.{name}.{version,constraint}",
    example: "dep.fastapi.version",
    description: "dependency versions and compatibility constraints",
  },
  {
    kind: "workflow",
    template: "user.workflow.{slug}",
    example: "user.workflow.primary",
    description: "working habits: main activities, release flow, approval habits",
  },
  {
    kind: "fact",
    template: "proj.fact.{slug} / sys.fact.{slug}",
    example: "proj.fact.monorepo",
    description: "other project / environment facts",
  },
];

/** Known kinds, in catalog order (mirrors `keys.CATALOG` key order). */
export const KNOWN_KINDS: readonly string[] = CATALOG.map((entry) => entry.kind);
