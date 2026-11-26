/**
 * Render the knowledge snapshot that goes into a host's system prompt.
 *
 * This is the one place where "the two hosts must agree" is visible to the *model*:
 * the same database must produce the same character sequence, otherwise OpenX and
 * OpenBuddy describe the user's memory differently and a model that learned one shape
 * misreads the other.
 *
 * Mirror of `openmemory/src/openmemory/context.py` — header, catalog line, intro line,
 * bullet format, clipping and budget arithmetic are all aligned with it. Two traps that
 * cost real debugging time:
 *
 * 1. **Length is counted in code points, not UTF-16 units.** Python's `len()` counts
 *    code points; `String.prototype.length` counts UTF-16 units, so an emoji (or any
 *    astral character) would make this side think a line is 2 chars longer than Python
 *    does. Every length and slice here goes through `Array.from`.
 * 2. **The catalog separator is ` · ` (U+00B7)**, not ASCII.
 *
 * Two contracts inherited from openx's `context/v1` protocol (and good sense):
 *
 * - no leading blank line and no separators: the consumer applies those;
 * - a budget is mandatory: memory must not crowd out the task itself. Over budget, we
 *   drop whole lines — never truncate a value mid-sentence.
 */

import type { MemoryDb } from "./db";
import { openMemoryDb } from "./db";
import type { KnowledgeValue } from "./knowledge";
import { DEFAULT_PROMPT_LIMIT, KnowledgeReader } from "./knowledge";
import { CATALOG } from "./keys";

/** Default character budget (matches `context.DEFAULT_CHAR_BUDGET`). */
export const DEFAULT_CHAR_BUDGET = 1600;

/**
 * Render order: earlier kinds are the ones an agent must know *before* acting.
 * Same tuple as `context.KIND_ORDER`.
 */
export const KIND_ORDER: readonly string[] = [
  "preference",
  "convention",
  "decision",
  "command",
  "dependency",
  "workflow",
  "fact",
];

/** Section header (matches `context.HEADER`). */
export const HEADER = "## Long-term Knowledge (openmemory)";

/** The "ask by key, not by search" hint (matches `context`'s intro verbatim). */
const INTRO =
  'Retrieve by exact key: `knowledge` tool, action="get". ' +
  "These are O(1) lookups — prefer them over searching.";

/** One-line key catalog (~200 chars; the full catalog goes in docs/keys.md). */
export function catalogLine(): string {
  return `Key catalog: ${CATALOG.map((entry) => entry.template).join(" · ")}`;
}

/** Render a set of knowledge values into a prompt fragment (empty when out of budget). */
export function renderKnowledgeFragment(
  values: readonly KnowledgeValue[],
  options: { budget?: number; includeCatalog?: boolean } = {},
): string {
  const budget = options.budget ?? DEFAULT_CHAR_BUDGET;
  const includeCatalog = options.includeCatalog ?? true;
  if (values.length === 0) return "";

  const ordered = [...values].sort(compareValues);
  const lines: string[] = [HEADER, ""];
  let used = codePointLength(HEADER) + 1;

  if (includeCatalog) {
    const catalog = catalogLine();
    if (used + codePointLength(catalog) + 1 <= budget) {
      lines.push(catalog, "");
      used += codePointLength(catalog) + 1;
    }
  }

  if (used + codePointLength(INTRO) + 1 <= budget) {
    lines.push(INTRO, "");
    used += codePointLength(INTRO) + 1;
  }

  let added = 0;
  for (const value of ordered) {
    const line = `- [${value.kind}] ${value.key} = ${clip(value.value, 140)}`;
    if (used + codePointLength(line) + 1 > budget) break;
    lines.push(line);
    used += codePointLength(line) + 1;
    added += 1;
  }

  // Not one line fit: contribute nothing at all. An empty fragment is a legal result
  // and the caller skips it; a header with no facts is worse than silence.
  if (added === 0) return "";
  return lines.join("\n");
}

/** Options for `loadKnowledgePrompt`. */
export interface LoadPromptOptions {
  /** Workspace whose project scope should be rendered. */
  readonly workspace?: string;
  /** Explicit scope, overriding `workspace`. */
  readonly scope?: string;
  /** Character budget (default `DEFAULT_CHAR_BUDGET`). */
  readonly budget?: number;
  /** Include the key catalog line (default `true`). */
  readonly includeCatalog?: boolean;
  /** Maximum rows considered (default `DEFAULT_PROMPT_LIMIT`). */
  readonly limit?: number;
  /** Database path override (defaults to `defaultMemoryDbPath()`). */
  readonly dbPath?: string;
}

/**
 * Render the fragment for a workspace, or `""` when memory is unavailable.
 *
 * Never throws. The prompt-assembly path must not be able to break the host: a missing
 * database, a schema mismatch, a deleted file mid-read — all of them degrade to "no
 * memories this turn", which is exactly what the Python plugin's `contribute()` does.
 */
export function loadKnowledgePrompt(options: LoadPromptOptions = {}): string {
  let db: MemoryDb | null = null;
  try {
    db = openMemoryDb({ dbPath: options.dbPath });
    return loadKnowledgePromptFrom(db, options);
  } catch {
    return "";
  } finally {
    db?.close();
  }
}

/** Same as `loadKnowledgePrompt`, on an already-open connection (caller closes). */
export function loadKnowledgePromptFrom(
  db: MemoryDb,
  options: LoadPromptOptions = {},
): string {
  const reader = new KnowledgeReader(db, {
    ...(options.scope !== undefined ? { scope: options.scope } : {}),
    ...(options.workspace !== undefined ? { workspace: options.workspace } : {}),
  });
  const target = options.scope ?? (options.workspace ? reader.scope : null) ?? "global";
  const values = reader.list({ scope: target, limit: options.limit ?? DEFAULT_PROMPT_LIMIT });
  if (values.length === 0) return "";
  return renderKnowledgeFragment(values, {
    ...(options.budget !== undefined ? { budget: options.budget } : {}),
    ...(options.includeCatalog !== undefined ? { includeCatalog: options.includeCatalog } : {}),
  });
}

/** Sort by `(kind rank, key)` — same order as `context.render`. */
function compareValues(left: KnowledgeValue, right: KnowledgeValue): number {
  const rank = kindRank(left.kind) - kindRank(right.kind);
  if (rank !== 0) return rank;
  if (left.key < right.key) return -1;
  return left.key > right.key ? 1 : 0;
}

function kindRank(kind: string): number {
  const index = KIND_ORDER.indexOf(kind);
  return index === -1 ? KIND_ORDER.length : index;
}

/** Flatten whitespace runs and clip to `limit` code points, appending an ellipsis. */
function clip(text: string, limit: number): string {
  const flat = text.split(/\s+/u).filter((part) => part.length > 0).join(" ");
  const points = Array.from(flat);
  if (points.length <= limit) return flat;
  return `${points.slice(0, limit - 1).join("")}…`;
}

/** Python's `len()`: count code points, not UTF-16 units. */
function codePointLength(text: string): number {
  return Array.from(text).length;
}
