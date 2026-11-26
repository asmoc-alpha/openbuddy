import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import {
  INSTANCE_ID_PATTERN,
  listInstanceDirectories,
  readInstanceMeta,
  writeInstanceMeta,
} from "@openbuddy/core/node";

const created: string[] = [];

function dataRoot(): string {
  const directory = mkdtempSync(path.join(tmpdir(), "openbuddy-instances-"));
  created.push(directory);
  return directory;
}

function instance(root: string, name: string, meta?: unknown): void {
  const directory = path.join(root, "workspaces", name);
  mkdirSync(directory, { recursive: true });
  if (meta) writeFileSync(path.join(directory, "instance.json"), JSON.stringify(meta));
}

const metaOf = (id: string) => ({
  id,
  origin: "generated",
  createdAt: "2026-11-25T00:00:00.000Z",
  headRevision: 1,
});

afterEach(() => {
  for (const directory of created.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("listInstanceDirectories", () => {
  it("is empty when nothing has been created yet", () => {
    expect(listInstanceDirectories(dataRoot())).toEqual([]);
  });

  it("lists the directories that could be instances, in name order", () => {
    const root = dataRoot();
    instance(root, "ws-20261125152024", metaOf("ws-20261125152024"));
    instance(root, "coding-war-room");
    instance(root, "daily-office-v1");

    expect(listInstanceDirectories(root).map((directory) => path.basename(directory))).toEqual([
      "coding-war-room",
      "daily-office-v1",
      "ws-20261125152024",
    ]);
  });

  it("leaves out files, quarantined copies and anything not shaped like an id", () => {
    const root = dataRoot();
    instance(root, "kept", metaOf("kept"));
    instance(root, "daily-office-v1.old-214055", metaOf("daily-office-v1"));
    instance(root, "daily-office-v1.stale-211747", metaOf("daily-office-v1"));
    instance(root, "9starts-with-a-digit");
    instance(root, "Has-Capitals");
    mkdirSync(path.join(root, "workspaces"), { recursive: true });
    writeFileSync(path.join(root, "workspaces", ".DS_Store"), "");

    expect(listInstanceDirectories(root).map((directory) => path.basename(directory))).toEqual([
      "kept",
    ]);
  });

  it("does not vouch for what is inside: a directory with no meta is still listed", () => {
    const root = dataRoot();
    instance(root, "hollow");
    const [directory] = listInstanceDirectories(root);
    expect(path.basename(directory!)).toBe("hollow");
    expect(readInstanceMeta(directory!)).toBeNull();
  });
});

describe("INSTANCE_ID_PATTERN", () => {
  it("accepts generated ids and kebab-case names, and nothing with a path in it", () => {
    expect(INSTANCE_ID_PATTERN.test("ws-20261125152024")).toBe(true);
    expect(INSTANCE_ID_PATTERN.test("coding-war-room")).toBe(true);
    expect(INSTANCE_ID_PATTERN.test("a")).toBe(true);
    for (const bad of ["", "9lives", "-lead", "../x", "a/b", "a.b", "A", "a b"]) {
      expect(INSTANCE_ID_PATTERN.test(bad)).toBe(false);
    }
  });
});
