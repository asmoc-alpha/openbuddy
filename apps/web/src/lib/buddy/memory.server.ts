import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";

import {
  MEMORY_CAP,
  parseBuddyMemoryNotes,
  parseBuddyMemoryWrite,
  type BuddyMemoryNote,
} from "@openbuddy/core";

/**
 * 长期记忆的存储:`<dataRoot>/buddy/memory.json`,一份数据,原子写。
 * 服务重启后记忆仍在;人可以删,Agent 只能通过写入工具追加。
 * dataRoot 以参数传入,避免与 templates.server 形成环。
 */

const MEMORY_FILE = "memory.json";

function memoryFile(dataRoot: string): string {
  return path.join(dataRoot, "buddy", MEMORY_FILE);
}

function readAll(dataRoot: string): BuddyMemoryNote[] {
  const file = memoryFile(dataRoot);
  if (!existsSync(file)) return [];
  try {
    return parseBuddyMemoryNotes(
      JSON.parse(readFileSync(file, "utf8")),
    );
  } catch {
    return [];
  }
}

function writeAll(dataRoot: string, notes: BuddyMemoryNote[]): void {
  const file = memoryFile(dataRoot);
  mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.tmp`;
  writeFileSync(temporary, `${JSON.stringify({ notes }, null, 2)}\n`, "utf8");
  renameSync(temporary, file);
}

export function listMemoryNotes(dataRoot: string): BuddyMemoryNote[] {
  return readAll(dataRoot);
}

export type MemoryWriteResult =
  | { ok: true; note: BuddyMemoryNote }
  | { ok: false; issues: string[] };

const DEDUPE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/** 追加一条记忆;同 kind 同文本 7 天内不重复,容量超限挤最旧的 episode。 */
export function appendMemoryNote(
  dataRoot: string,
  input: unknown,
  options: { workspaceId?: string; origin?: BuddyMemoryNote["origin"] } = {},
): MemoryWriteResult {
  const parsed = parseBuddyMemoryWrite(input);
  if (!parsed.ok) return { ok: false, issues: parsed.issues };

  const notes = readAll(dataRoot);
  const now = Date.now();
  const duplicate = notes.find(
    (note) =>
      note.kind === parsed.kind &&
      note.text === parsed.text &&
      now - Date.parse(note.at) < DEDUPE_WINDOW_MS,
  );
  if (duplicate) return { ok: true, note: duplicate };

  const note: BuddyMemoryNote = {
    id: `m-${Date.now().toString(36)}-${randomBytes(3).toString("hex")}`,
    at: new Date().toISOString(),
    kind: parsed.kind,
    text: parsed.text,
    ...(parsed.tags ? { tags: parsed.tags } : {}),
    ...(options.workspaceId ?? parsed.workspaceId
      ? { workspaceId: (options.workspaceId ?? parsed.workspaceId)! }
      : {}),
    ...(options.origin ? { origin: options.origin } : {}),
  };

  const kept: BuddyMemoryNote[] = [note, ...notes];
  if (kept.length > MEMORY_CAP) {
    // 决定与偏好留到最后;episode 从最旧开始挤。
    const overflow = kept.length - MEMORY_CAP;
    let removed = 0;
    const survivors: BuddyMemoryNote[] = [];
    for (const candidate of [...kept].sort((a, b) => b.at.localeCompare(a.at))) {
      if (
        removed < overflow &&
        candidate.kind === "episode" &&
        candidate.id !== note.id
      ) {
        removed += 1;
        continue;
      }
      survivors.push(candidate);
    }
    writeAll(dataRoot, survivors);
    return { ok: true, note };
  }
  writeAll(dataRoot, kept);
  return { ok: true, note };
}

export function deleteMemoryNote(dataRoot: string, id: string): boolean {
  const notes = readAll(dataRoot);
  const rest = notes.filter((note) => note.id !== id);
  if (rest.length === notes.length) return false;
  writeAll(dataRoot, rest);
  return true;
}

/** 注入 Agent 提示的记忆段:最近几条,一行一条。 */
export function memoryContextBlock(
  dataRoot: string,
  max = 10,
): string {
  const notes = listMemoryNotes(dataRoot).slice(0, max);
  if (notes.length === 0) {
    return "长期记忆:暂时是空的。遇到值得长期记住的偏好、决定或事实,用 memory_write 记下来。";
  }
  const kindLabel = {
    fact: "事实",
    decision: "决定",
    episode: "经过",
    preference: "偏好",
  } as const;
  const lines = notes.map(
    (note) =>
      `- [${kindLabel[note.kind]}] ${note.text}(${note.at.slice(0, 10)}${note.workspaceId ? `,工作台 ${note.workspaceId}` : ""})`,
  );
  return `长期记忆(最近 ${notes.length} 条,跨会话持久):\n${lines.join("\n")}`;
}
