import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import type { Operation } from "fast-json-patch";
import { afterEach, describe, expect, it } from "vitest";

import {
  FileRevisionStore,
  WorkspaceInstanceError,
  instanceMetaPath,
  readInstanceMeta,
  synthesizeInstanceMeta,
  writeInstanceMeta,
} from "@openbuddy/core/node";

import { lightOfficeWorkspace, testContext } from "./helpers";

const temporaryDirectories: string[] = [];

function tempDir(): string {
  const directory = mkdtempSync(path.join(tmpdir(), "openbuddy-instance-"));
  temporaryDirectories.push(directory);
  return directory;
}

function titlePatch(title: string): Operation[] {
  return [{ op: "replace", path: "/title", value: title }];
}

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("FileRevisionStore.open", () => {
  it("restores head, history, and intents", () => {
    const seed = lightOfficeWorkspace();
    const directory = tempDir();
    const store = new FileRevisionStore(seed, testContext, directory);

    store.apply({ patch: titlePatch("第一版"), by: "ai", intent: "改名一" });
    store.apply({ patch: titlePatch("第二版"), by: "user", intent: "改名二" });

    const reopened = FileRevisionStore.open(seed, testContext, directory);
    expect(reopened.getRevision()).toBe(seed.revision + 2);
    expect(reopened.getCurrent().title).toBe("第二版");
    expect(reopened.list()).toHaveLength(3);
    expect(reopened.list()[2]?.intent).toBe("改名二");
    expect(reopened.repairedHead).toBe(false);
  });

  it("ignores revisions above HEAD after rollback + apply", () => {
    const seed = lightOfficeWorkspace();
    const directory = tempDir();
    const store = new FileRevisionStore(seed, testContext, directory);

    store.apply({ patch: titlePatch("A") });
    store.apply({ patch: titlePatch("B") });
    store.rollbackTo(seed.revision);
    store.apply({ patch: titlePatch("C") });

    expect(existsSync(path.join(directory, "rev-0007.json"))).toBe(true);

    const reopened = FileRevisionStore.open(seed, testContext, directory);
    expect(reopened.getRevision()).toBe(seed.revision + 1);
    expect(reopened.getCurrent().title).toBe("C");
    expect(reopened.list()).toHaveLength(2);
  });

  it("repairs a corrupt HEAD snapshot", () => {
    const seed = lightOfficeWorkspace();
    const directory = tempDir();
    const store = new FileRevisionStore(seed, testContext, directory);
    store.apply({ patch: titlePatch("A") });
    store.apply({ patch: titlePatch("B") });

    writeFileSync(path.join(directory, "rev-0007.json"), "{ not json");

    const reopened = FileRevisionStore.open(seed, testContext, directory);
    expect(reopened.getRevision()).toBe(seed.revision + 1);
    expect(reopened.getCurrent().title).toBe("A");
    expect(reopened.repairedHead).toBe(true);
  });

  it("falls back to the highest valid revision when HEAD is missing a file", () => {
    const seed = lightOfficeWorkspace();
    const directory = tempDir();
    const store = new FileRevisionStore(seed, testContext, directory);
    store.apply({ patch: titlePatch("A") });

    writeFileSync(path.join(directory, "HEAD"), "999\n");

    const reopened = FileRevisionStore.open(seed, testContext, directory);
    expect(reopened.getRevision()).toBe(seed.revision + 1);
    expect(reopened.repairedHead).toBe(true);
  });

  it("throws corrupt-state when no snapshot is usable", () => {
    const seed = lightOfficeWorkspace();
    const directory = tempDir();
    const store = new FileRevisionStore(seed, testContext, directory);
    store.apply({ patch: titlePatch("A") });

    writeFileSync(path.join(directory, "rev-0005.json"), "{ broken");
    writeFileSync(path.join(directory, "rev-0006.json"), "{ broken");

    expect(() => FileRevisionStore.open(seed, testContext, directory)).toThrow(
      WorkspaceInstanceError,
    );
  });

  it("initializes from the seed when HEAD is absent", () => {
    const seed = lightOfficeWorkspace();
    const directory = tempDir();
    const store = new FileRevisionStore(seed, testContext, directory);
    store.apply({ patch: titlePatch("A") });
    rmSync(path.join(directory, "HEAD"));

    const reopened = FileRevisionStore.open(seed, testContext, directory);
    expect(reopened.getRevision()).toBe(seed.revision);
    expect(reopened.getCurrent().title).toBe(seed.title);
    expect(readFileSync(path.join(directory, "HEAD"), "utf8").trim()).toBe(
      String(seed.revision),
    );
  });
});

describe("instance metadata", () => {
  it("round-trips and synthesizes metadata", () => {
    const directory = tempDir();
    const meta = synthesizeInstanceMeta({
      id: "light-office",
      templateId: "light-office",
      templateVersion: "1.2.0",
      createdAt: "2026-11-18T10:00:00Z",
      headRevision: 5,
    });

    expect(readInstanceMeta(directory)).toBeNull();
    writeInstanceMeta(directory, meta);
    expect(readInstanceMeta(directory)).toEqual(meta);
    expect(existsSync(instanceMetaPath(directory))).toBe(true);
  });

  it("returns null for corrupt metadata", () => {
    const directory = tempDir();
    writeFileSync(instanceMetaPath(directory), "{ broken");
    expect(readInstanceMeta(directory)).toBeNull();
  });
});
