/**
 * openmemory — the read-only TypeScript side of the shared memory database.
 *
 * One SQLite file (`~/.openmemory/memory.db`) is written by the Python package and read
 * by both hosts. This module is the whole TypeScript surface: open the file, read
 * knowledge/information, render the prompt fragment. There is deliberately **no**
 * write path — see `db.ts` for why a second implementation of conflict adjudication
 * would be worse than no implementation.
 *
 *     import { loadKnowledgePrompt, openMemoryDb, KnowledgeReader } from "@openbuddy/core/node";
 *
 *     const fragment = loadKnowledgePrompt({ workspace: process.cwd() }); // "" when empty
 *     const db = openMemoryDb();
 *     try {
 *       const command = new KnowledgeReader(db, { workspace: process.cwd() })
 *         .get("proj.test.command")?.value;
 *     } finally {
 *       db.close();
 *     }
 *
 * Consistency with Python is enforced by tests, not by good intentions:
 * `openmemory/tests/test_sql_parity.py` compares `schema.ts` byte for byte against
 * `schema/*.sql` and replays the shared fixture (`tests/fixtures/seed.json`) through
 * this code, expecting the same strings Python produces.
 */

export {
  SCHEMA_VERSION,
  SCHEMA_V1_SQL,
  SCHEMA_V2_SQL,
  MIGRATIONS,
} from "./schema";

export {
  ENV_DB,
  MemoryDb,
  MemorySchemaMismatchError,
  MemoryUnavailableError,
  defaultMemoryDbPath,
  openMemoryDb,
  tryOpenMemoryDb,
  type OpenMemoryDbOptions,
  type SqlValue,
  type Statement,
} from "./db";

export {
  CATALOG,
  GLOBAL,
  InvalidKeyError,
  KNOWN_KINDS,
  MAX_KEY_LENGTH,
  PROJECT_PREFIX,
  isValidKey,
  projectHash,
  projectScope,
  resolveWorkspace,
  validateKey,
  type KeyCatalogEntry,
} from "./keys";

export { STOPWORDS, queryTerms, tokenize } from "./tokens";

export {
  DEFAULT_PROMPT_LIMIT,
  KnowledgeReader,
  type HistoryEntry,
  type InfoRecord,
  type KnowledgeValue,
  type ScopeOptions,
  type SearchHit,
} from "./knowledge";

export {
  DEFAULT_CHAR_BUDGET,
  HEADER,
  KIND_ORDER,
  catalogLine,
  loadKnowledgePrompt,
  loadKnowledgePromptFrom,
  renderKnowledgeFragment,
  type LoadPromptOptions,
} from "./inject";
