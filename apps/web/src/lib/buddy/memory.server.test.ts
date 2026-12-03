import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import {
  appendMemoryNote,
  listMemoryNotes,
  deleteMemoryNote,
} from "./memory.server";

const created: string[] = [];

afterEach(() => {
  for (const directory of created) rmSync(directory, { recursive: true, force: true });
  created.length = 0;
});

function dataRoot(): string {
  const directory = mkdtempSync(path.join(tmpdir(), "openbuddy-mem-"));
  created.push(directory);
  mkdirSync(directory, { recursive: true });
  return directory;
}

describe("appendMemoryNote", () => {
  it("appends and lists newest first", () => {
    const root = dataRoot();
    const first = appendMemoryNote(root, { kind: "fact", text: "部署用 pnpm" }, { origin: "chat" });
    const second = appendMemoryNote(root, { kind: "episode", text: "任务「X」完成" }, { origin: "task" });
    expect(first.ok && second.ok).toBe(true);
    const notes = listMemoryNotes(root);
    expect(notes).toHaveLength(2);
    expect(notes[0]?.text).toBe("任务「X」完成");
    expect(notes[0]?.origin).toBe("task");
  });

  it("dedupes same kind + text within seven days", () => {
    const root = dataRoot();
    appendMemoryNote(root, { kind: "preference", text: "回复用中文" });
    const again = appendMemoryNote(root, { kind: "preference", text: "回复用中文" });
    expect(again.ok).toBe(true);
    expect(listMemoryNotes(root)).toHaveLength(1);
    expect(appendMemoryNote(root, { kind: "fact", text: "回复用中文" }).ok).toBe(true);
    expect(listMemoryNotes(root)).toHaveLength(2);
  });

  it("surfaces validation issues", () => {
    const result = appendMemoryNote(dataRoot(), { kind: "vibes", text: "" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues.length).toBeGreaterThan(0);
  });

  it("deletes a note by id", () => {
    const root = dataRoot();
    const written = appendMemoryNote(root, { kind: "fact", text: "临时" });
    if (!written.ok) throw new Error("write failed");
    expect(deleteMemoryNote(root, written.note.id)).toBe(true);
    expect(deleteMemoryNote(root, written.note.id)).toBe(false);
    expect(listMemoryNotes(root)).toHaveLength(0);
  });
});
