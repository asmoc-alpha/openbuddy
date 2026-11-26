import { mkdirSync, symlinkSync } from "node:fs";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import {
  CATALOG,
  GLOBAL,
  InvalidKeyError,
  MAX_KEY_LENGTH,
  isValidKey,
  projectHash,
  projectScope,
  resolveWorkspace,
  validateKey,
} from "@openbuddy/core/node";

import { cleanupTempDirs, hasSharedFixture, loadSeed, tempDir } from "./helpers";

afterEach(cleanupTempDirs);

describe("validateKey", () => {
  it("accepts the published shapes", () => {
    for (const key of [
      "proj.test.command",
      "user.pref.reply_language",
      "dep.fastapi.constraint",
      "decision.cache.rationale",
      "convention.naming.python",
    ]) {
      expect(validateKey(key)).toBe(key);
      expect(isValidKey(key)).toBe(true);
    }
  });

  it("rejects anything that would fork the key space", () => {
    for (const key of [
      "Build.Command",
      "proj..command",
      "user.pref.reply language",
      "项目.测试.命令",
      ".leading",
      "trailing.",
      "proj",
      "",
    ]) {
      expect(isValidKey(key), key).toBe(false);
      expect(() => validateKey(key), key).toThrow(InvalidKeyError);
    }
  });

  it("caps the length", () => {
    const long = `user.pref.${"x".repeat(MAX_KEY_LENGTH)}`;
    expect(isValidKey(long)).toBe(false);
    expect(() => validateKey(long)).toThrow(/too long/);
  });

  it("says what to do instead of just what went wrong", () => {
    expect(() => validateKey("Build.Command")).toThrow(/e\.g\. 'proj\.test\.command'/);
  });
});

describe("projectHash", () => {
  it("matches the shared cross-language cases", () => {
    if (!hasSharedFixture) return;
    for (const testCase of loadSeed().hash_cases) {
      expect(projectHash(testCase.workspace)).toBe(testCase.hash);
      expect(projectScope(testCase.workspace)).toBe(`project:${testCase.hash}`);
    }
  });

  it("is 16 lowercase hex characters", () => {
    expect(projectHash(tempDir())).toMatch(/^[0-9a-f]{16}$/);
  });

  /**
   * Paired with `test_project_hash_resolves_symlinks_of_missing_leaves` in
   * `openmemory/tests/test_sql_parity.py`.
   *
   * The bug this guards: `realpathSync.native` throws ENOENT when the *whole* path is
   * missing, so "try native, else `path.resolve`" silently returns an unresolved path —
   * and `path.resolve` does not follow symlinks. Python's `Path.resolve()` resolves the
   * longest existing prefix, so the two sides produced different hashes for the same
   * workspace (macOS: `/var` → `/private/var`), splitting one project into two scopes
   * without either side reporting an error.
   */
  it("resolves symlinks of missing leaves like Python's Path.resolve", () => {
    const directory = tempDir();
    const real = path.join(directory, "real");
    mkdirSync(real);
    symlinkSync(real, path.join(directory, "link"));

    const viaLink = projectScope(path.join(directory, "link", "not-created-yet"));
    const viaReal = projectScope(path.join(directory, "real", "not-created-yet"));
    expect(viaLink).toBe(viaReal);
    expect(resolveWorkspace(path.join(directory, "link", "not-created-yet"))).toBe(
      path.join(resolveWorkspace(real), "not-created-yet"),
    );
  });

  it("keeps a non-existent path verbatim after resolving its prefix", () => {
    const directory = tempDir();
    const target = path.join(directory, "proj");
    expect(resolveWorkspace(target)).toBe(path.join(resolveWorkspace(directory), "proj"));
  });
});

describe("catalog", () => {
  it("publishes every kind in the same order as the Python side", () => {
    expect(CATALOG.map((entry) => entry.kind)).toEqual([
      "command",
      "convention",
      "preference",
      "decision",
      "dependency",
      "workflow",
      "fact",
    ]);
  });

  it("keeps examples valid and inside their own namespace", () => {
    for (const entry of CATALOG) {
      expect(isValidKey(entry.example), entry.example).toBe(true);
    }
  });

  it("exposes the global scope name", () => {
    expect(GLOBAL).toBe("global");
  });
});
