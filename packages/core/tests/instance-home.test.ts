import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import {
  INSTANCE_ID_PATTERN,
  instancesRoot,
  readInstanceMeta,
  setInstanceHome,
  synthesizeInstanceMeta,
  writeInstanceMeta,
} from "@openbuddy/core/node";

const created: string[] = [];

afterEach(() => {
  for (const directory of created) rmSync(directory, { recursive: true, force: true });
  created.length = 0;
});

function dataRoot(): string {
  const directory = mkdtempSync(path.join(tmpdir(), "openbuddy-home-"));
  created.push(directory);
  mkdirSync(instancesRoot(directory), { recursive: true });
  return directory;
}

function instance(root: string, id: string): void {
  const directory = path.join(instancesRoot(root), id);
  mkdirSync(directory, { recursive: true });
  writeInstanceMeta(
    directory,
    synthesizeInstanceMeta({ id, createdAt: "2026-11-28T00:00:00.000Z", headRevision: 1 }),
  );
}

function homeOf(root: string, id: string): boolean {
  const meta = readInstanceMeta(path.join(instancesRoot(root), id));
  return meta?.home === true;
}

describe("setInstanceHome", () => {
  it("marks one instance as home", () => {
    const root = dataRoot();
    instance(root, "alpha");
    expect(setInstanceHome(root, "alpha", true)).toBe("ok");
    expect(homeOf(root, "alpha")).toBe(true);
  });

  it("moves the mark: at most one instance is home", () => {
    const root = dataRoot();
    instance(root, "alpha");
    instance(root, "beta");
    setInstanceHome(root, "alpha", true);
    setInstanceHome(root, "beta", true);
    expect(homeOf(root, "beta")).toBe(true);
    expect(homeOf(root, "alpha")).toBe(false);
  });

  it("clears the mark without touching the rest of the record", () => {
    const root = dataRoot();
    instance(root, "alpha");
    setInstanceHome(root, "alpha", true);
    expect(setInstanceHome(root, "alpha", false)).toBe("ok");
    const meta = readInstanceMeta(path.join(instancesRoot(root), "alpha"));
    expect(meta?.home).toBeUndefined();
    expect(meta?.createdAt).toBe("2026-11-28T00:00:00.000Z");
    expect(homeOf(root, "alpha")).toBe(false);
  });

  it("refuses ids that are not instances", () => {
    const root = dataRoot();
    instance(root, "alpha");
    expect(setInstanceHome(root, "missing", true)).toBe("not-found");
    expect(setInstanceHome(root, "../escape", true)).toBe("not-found");
    expect(homeOf(root, "alpha")).toBe(false);
  });

  it("still lets ids name directories only under workspaces", () => {
    expect(INSTANCE_ID_PATTERN.test("War-Room")).toBe(false);
    expect(INSTANCE_ID_PATTERN.test("war-room-2")).toBe(true);
  });
});
