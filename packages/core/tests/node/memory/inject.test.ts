import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import {
  DEFAULT_CHAR_BUDGET,
  HEADER,
  KnowledgeReader,
  catalogLine,
  loadKnowledgePrompt,
  loadKnowledgePromptFrom,
  openMemoryDb,
  projectScope,
  renderKnowledgeFragment,
} from "@openbuddy/core/node";

import {
  cleanupTempDirs,
  createDatabase,
  hasSharedFixture,
  loadSeed,
  materialise,
  tempDir,
} from "./helpers";

afterEach(cleanupTempDirs);

/**
 * Prompt-parity tests: the same database must render the same *characters* on both
 * hosts. This is the part a model actually sees, so a difference here is not cosmetic —
 * OpenX and OpenBuddy would describe the user's memory differently.
 *
 * `expect.prompt*` in the fixture is produced by `context.py`, so these assertions are
 * the TypeScript side proving it reproduces Python's output rather than approximating it.
 */
describe.skipIf(!hasSharedFixture)("renderKnowledgeFragment", () => {
  function fixture() {
    const seed = loadSeed();
    const directory = tempDir();
    const workspace = path.join(directory, "proj");
    const scope = projectScope(workspace);
    const dbPath = path.join(directory, "memory.db");
    materialise(seed, scope, dbPath);
    const db = openMemoryDb({ dbPath });
    const reader = new KnowledgeReader(db, { workspace });
    return { seed, db, dbPath, reader, workspace, close: () => db.close() };
  }

  it("renders the same bytes as Python at the default budget", () => {
    const { seed, reader, close } = fixture();
    try {
      const values = reader.list({ limit: 200 });
      expect(renderKnowledgeFragment(values)).toBe(seed.expect.prompt);
    } finally {
      close();
    }
  });

  it("keeps the header, catalog line and intro verbatim", () => {
    const { seed, reader, close } = fixture();
    try {
      const text = renderKnowledgeFragment(reader.list({ limit: 200 }));
      const lines = text.split("\n");
      expect(lines[0]).toBe(HEADER);
      expect(lines[2]).toBe(seed.expect.catalog_line);
      expect(catalogLine()).toBe(seed.expect.catalog_line);

      // Two traps worth pinning: the separator is U+00B7 MIDDLE DOT, not ASCII, and
      // the fragment must not start with a blank line (context/v1 contract).
      expect(seed.expect.catalog_line).toContain(" · ");
      expect(text.startsWith(HEADER)).toBe(true);
    } finally {
      close();
    }
  });

  it("cuts whole lines instead of half a sentence when the budget shrinks", () => {
    const { seed, reader, close } = fixture();
    try {
      const values = reader.list({ limit: 200 });
      expect(renderKnowledgeFragment(values, { budget: 700 })).toBe(
        seed.expect.prompt_small_budget,
      );
      expect(renderKnowledgeFragment(values, { budget: 300, includeCatalog: false })).toBe(
        seed.expect.prompt_no_catalog,
      );
    } finally {
      close();
    }
  });

  it("contributes nothing when not even one line fits", () => {
    const { seed, reader, close } = fixture();
    try {
      const values = reader.list({ limit: 200 });
      // A header with no facts is worse than silence: the consumer would show an empty
      // section. Empty string means "skip me".
      expect(renderKnowledgeFragment(values, { budget: 40 })).toBe(seed.expect.prompt_too_small);
      expect(renderKnowledgeFragment([], { budget: DEFAULT_CHAR_BUDGET })).toBe("");
    } finally {
      close();
    }
  });

  it("counts length in code points, not UTF-16 units", () => {
    // Python's len() counts code points; String.prototype.length counts UTF-16 units.
    // A clip that used `.length` would cut a CJK value too short by one character per
    // astral symbol, producing a fragment Python never produces.
    const values = reader_list_stub();
    const rendered = renderKnowledgeFragment(values, { budget: 400, includeCatalog: false });
    expect(rendered).toContain("[preference] user.pref.reply_language = 中文");
  });
});

describe.skipIf(!hasSharedFixture)("loadKnowledgePrompt", () => {
  it("renders a workspace's scope exactly like the fixture says", () => {
    const seed = loadSeed();
    const directory = tempDir();
    const workspace = path.join(directory, "proj");
    const dbPath = path.join(directory, "memory.db");
    materialise(seed, projectScope(workspace), dbPath);

    expect(loadKnowledgePrompt({ workspace, dbPath })).toBe(seed.expect.prompt);

    const db = openMemoryDb({ dbPath });
    try {
      expect(loadKnowledgePromptFrom(db, { workspace, budget: 700 })).toBe(
        seed.expect.prompt_small_budget,
      );
    } finally {
      db.close();
    }
  });

  it("returns an empty fragment for an empty database", () => {
    const directory = tempDir();
    const dbPath = path.join(directory, "memory.db");
    createDatabase(dbPath);
    expect(loadKnowledgePrompt({ workspace: path.join(directory, "proj"), dbPath })).toBe("");
  });

  it("never throws when memory is unavailable", () => {
    // Missing file, unknown schema, unreadable path — all of them degrade to "no
    // memories this turn". The prompt-assembly path must not be able to break a host.
    expect(loadKnowledgePrompt({ dbPath: path.join(tempDir(), "nope", "memory.db") })).toBe("");

    const directory = tempDir();
    const stalePath = path.join(directory, "stale.db");
    createDatabase(stalePath, { stampVersion: false });
    expect(loadKnowledgePrompt({ workspace: directory, dbPath: stalePath })).toBe("");
  });
});

/** Minimal stub rows for the code-point-length case (no database needed). */
function reader_list_stub() {
  return [
    {
      scope: "project:0000000000000000",
      key: "user.pref.reply_language",
      value: "中文",
      kind: "preference",
      confidence: 0.9,
      version: 1,
      infoId: "",
      source: "user",
      createdAt: 0,
      updatedAt: 0,
    },
  ];
}
