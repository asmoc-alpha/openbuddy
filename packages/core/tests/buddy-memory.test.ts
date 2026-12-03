import { describe, expect, it } from "vitest";

import {
  parseBuddyMemoryNote,
  parseBuddyMemoryNotes,
  parseBuddyMemoryWrite,
} from "@openbuddy/core";

const valid = {
  id: "m-abc",
  at: "2026-12-04T10:00:00.000Z",
  kind: "decision",
  text: "部署用 pnpm,不用 npm",
  tags: ["deploy"],
};

describe("parseBuddyMemoryNote", () => {
  it("accepts a well-formed note", () => {
    const note = parseBuddyMemoryNote(valid);
    expect(note).not.toBeNull();
    expect(note?.kind).toBe("decision");
    expect(note?.tags).toEqual(["deploy"]);
  });

  it("rejects unknown kinds and missing text", () => {
    expect(parseBuddyMemoryNote({ ...valid, kind: "vibes" })).toBeNull();
    expect(parseBuddyMemoryNote({ ...valid, text: "  " })).toBeNull();
    expect(parseBuddyMemoryNote({ ...valid, at: "" })).toBeNull();
    expect(parseBuddyMemoryNote("记忆")).toBeNull();
  });

  it("truncates over-long text instead of losing it", () => {
    const note = parseBuddyMemoryNote({ ...valid, text: "记".repeat(500) });
    expect(note?.text.length).toBe(400);
  });

  it("caps tags at six", () => {
    const note = parseBuddyMemoryNote({ ...valid, tags: ["a", "b", "c", "d", "e", "f", "g", "h"] });
    expect(note?.tags?.length).toBe(6);
  });

  it("skips broken entries when parsing the whole file", () => {
    const notes = parseBuddyMemoryNotes({
      notes: [valid, { id: "x", kind: 1 }, null, { ...valid, id: "m-2", at: "2026-12-05T00:00:00Z" }],
    });
    expect(notes.map((note) => note.id)).toEqual(["m-2", "m-abc"]);
  });
});

describe("parseBuddyMemoryWrite", () => {
  it("validates kind and text", () => {
    expect(parseBuddyMemoryWrite({ kind: "fact", text: "x" }).ok).toBe(true);
    expect(parseBuddyMemoryWrite({ kind: "mood", text: "x" }).ok).toBe(false);
    expect(parseBuddyMemoryWrite({ kind: "fact", text: "" }).ok).toBe(false);
  });

  it("bounds the text and tags", () => {
    expect(
      parseBuddyMemoryWrite({ kind: "fact", text: "长".repeat(401) }).ok,
    ).toBe(false);
    expect(
      parseBuddyMemoryWrite({
        kind: "fact",
        text: "x",
        tags: ["1", "2", "3", "4", "5", "6", "7"],
      }).ok,
    ).toBe(false);
  });
});
