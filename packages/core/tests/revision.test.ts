import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import type { Operation } from "fast-json-patch";
import { afterEach, describe, expect, it } from "vitest";

import { MemoryRevisionStore } from "@openbuddy/core";
import { FileRevisionStore } from "@openbuddy/core/node";

import { lightOfficeWorkspace, testContext } from "./helpers";

const titlePatch: Operation[] = [
  { op: "replace", path: "/title", value: "改造后的工作台" },
];

const temporaryDirectories: string[] = [];

function temporaryDirectory(): string {
  const directory = mkdtempSync(path.join(tmpdir(), "openbuddy-rev-"));
  temporaryDirectories.push(directory);
  return directory;
}

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("MemoryRevisionStore", () => {
  it("applies a valid patch atomically and bumps revision", () => {
    const seed = lightOfficeWorkspace();
    const store = new MemoryRevisionStore(seed, testContext);
    const result = store.apply({ patch: titlePatch, by: "ai", intent: "改个名" });

    expect(result.ok).toBe(true);
    expect(store.getRevision()).toBe(seed.revision + 1);
    expect(store.getCurrent().title).toBe("改造后的工作台");
    expect(store.getCurrent().editedBy).toBe("ai");
    expect(store.list()).toHaveLength(2);
    expect(store.list()[1]?.intent).toBe("改个名");
  });

  it("rejects invalid edits and leaves the store untouched", () => {
    const seed = lightOfficeWorkspace();
    const store = new MemoryRevisionStore(seed, testContext);
    const result = store.apply({
      patch: [{ op: "replace", path: "/title", value: 42 }],
    });

    expect(result.ok).toBe(false);
    expect(store.getRevision()).toBe(seed.revision);
    expect(store.getCurrent().title).toBe(seed.title);
  });

  it("rejects malformed patches", () => {
    const seed = lightOfficeWorkspace();
    const store = new MemoryRevisionStore(seed, testContext);
    const result = store.apply({
      patch: [{ op: "replace", path: "/does/not/exist", value: 1 }],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors[0]?.code).toBe("patch-invalid");
    }
    expect(store.getRevision()).toBe(seed.revision);
  });

  it("rolls back, undoes, and resets to the seed", () => {
    const seed = lightOfficeWorkspace();
    const store = new MemoryRevisionStore(seed, testContext);
    store.apply({ patch: titlePatch });
    store.apply({
      patch: [{ op: "replace", path: "/title", value: "第二版" }],
    });

    expect(store.rollbackTo(seed.revision).title).toBe(seed.title);
    expect(store.getRevision()).toBe(seed.revision);

    store.apply({ patch: titlePatch });
    expect(store.undo()?.title).toBe(seed.title);
    expect(store.undo()).toBeNull();

    store.apply({ patch: titlePatch });
    expect(store.resetToBaseTemplate().title).toBe(seed.title);
  });
});

describe("FileRevisionStore", () => {
  it("persists snapshots and HEAD", () => {
    const seed = lightOfficeWorkspace();
    const directory = temporaryDirectory();
    const store = new FileRevisionStore(seed, testContext, directory);

    expect(existsSync(path.join(directory, "rev-0005.json"))).toBe(true);
    expect(readFileSync(path.join(directory, "HEAD"), "utf8").trim()).toBe("5");

    const result = store.apply({ patch: titlePatch });
    expect(result.ok).toBe(true);
    expect(readFileSync(path.join(directory, "HEAD"), "utf8").trim()).toBe("6");
    const persisted = JSON.parse(
      readFileSync(path.join(directory, "rev-0006.json"), "utf8"),
    ) as { title: string };
    expect(persisted.title).toBe("改造后的工作台");
  });

  it("does not persist rejected edits", () => {
    const seed = lightOfficeWorkspace();
    const directory = temporaryDirectory();
    const store = new FileRevisionStore(seed, testContext, directory);
    const result = store.apply({
      patch: [{ op: "replace", path: "/title", value: 42 }],
    });
    expect(result.ok).toBe(false);
    expect(existsSync(path.join(directory, "rev-0006.json"))).toBe(false);
  });
});
