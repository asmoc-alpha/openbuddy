/**
 * OpenBuddy 的长期记忆:一个平台级 Agent 在会话之间记住的事实、决定与
 * 经过。记忆是数据,不是魔法——每条都有种类、时间与来源,人可以查看与
 * 删除;Agent 只能通过记忆工具写入,写入前服务端重新校验。
 */

export type BuddyMemoryKind = "fact" | "decision" | "episode" | "preference";

export interface BuddyMemoryNote {
  id: string;
  at: string;
  kind: BuddyMemoryKind;
  text: string;
  tags?: string[];
  /** 记忆涉及的工作台,跨项目的记忆没有它。 */
  workspaceId?: string;
  /** 怎么来的:一次对话、一个任务的结局,或 Agent 主动记下。 */
  origin?: "chat" | "task" | "agent";
}

export const MEMORY_KINDS: BuddyMemoryKind[] = [
  "fact",
  "decision",
  "episode",
  "preference",
];

const TEXT_MAX = 400;
const TAGS_MAX = 6;
const TAG_MAX = 24;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringOf(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

/** 单条记忆的容忍解析;text 超限截断而不是拒绝——记忆宁可留痕也不丢失。 */
export function parseBuddyMemoryNote(
  input: unknown,
): BuddyMemoryNote | null {
  if (!isRecord(input)) return null;
  const id = stringOf(input.id);
  const at = stringOf(input.at);
  const kind = stringOf(input.kind);
  const text = stringOf(input.text)?.trim();
  if (!id || !at || !kind || !text) return null;
  if (!MEMORY_KINDS.includes(kind as BuddyMemoryKind)) return null;

  const tagsRaw = Array.isArray(input.tags) ? input.tags : [];
  const tags = tagsRaw
    .filter((tag): tag is string => typeof tag === "string" && tag.trim() !== "")
    .map((tag) => tag.trim().slice(0, TAG_MAX))
    .slice(0, TAGS_MAX);

  const workspaceId = stringOf(input.workspaceId);
  const origin = stringOf(input.origin);

  return {
    id,
    at,
    kind: kind as BuddyMemoryKind,
    text: text.slice(0, TEXT_MAX),
    ...(tags.length > 0 ? { tags } : {}),
    ...(workspaceId ? { workspaceId } : {}),
    ...(origin === "chat" || origin === "task" || origin === "agent"
      ? { origin }
      : {}),
  };
}

/** 整份记忆文件的容忍解析:坏条目跳过,其余按时间倒序。 */
export function parseBuddyMemoryNotes(
  input: unknown,
): BuddyMemoryNote[] {
  if (!isRecord(input)) return [];
  const notes = Array.isArray(input.notes) ? input.notes : [];
  const parsed = notes
    .map((note) => parseBuddyMemoryNote(note))
    .filter((note): note is BuddyMemoryNote => note !== null);
  return parsed.sort((left, right) => right.at.localeCompare(left.at));
}

/** 校验一次写入请求(kind/text/tags);id 与时间由服务端生成。 */
export function parseBuddyMemoryWrite(
  input: unknown,
): { ok: true; kind: BuddyMemoryKind; text: string; tags?: string[]; workspaceId?: string }
  | { ok: false; issues: string[] } {
  const issues: string[] = [];
  if (!isRecord(input)) return { ok: false, issues: ["写入必须是对象"] };

  const kind = stringOf(input.kind);
  if (!kind || !MEMORY_KINDS.includes(kind as BuddyMemoryKind)) {
    issues.push(`kind 必须是:${MEMORY_KINDS.join(" / ")}`);
  }
  const text = stringOf(input.text)?.trim();
  if (!text) {
    issues.push("text 必填");
  } else if (text.length > TEXT_MAX) {
    issues.push(`text 最长 ${TEXT_MAX} 个字符`);
  }

  const tagsRaw = Array.isArray(input.tags) ? input.tags : [];
  if (tagsRaw.length > TAGS_MAX) {
    issues.push(`tags 最多 ${TAGS_MAX} 个`);
  }
  const tags = tagsRaw
    .filter((tag): tag is string => typeof tag === "string" && tag.trim() !== "")
    .map((tag) => tag.trim().slice(0, TAG_MAX));

  const workspaceId = stringOf(input.workspaceId);

  if (issues.length > 0) return { ok: false, issues };
  return {
    ok: true,
    kind: kind as BuddyMemoryKind,
    text: text!.slice(0, TEXT_MAX),
    ...(tags.length > 0 ? { tags } : {}),
    ...(workspaceId ? { workspaceId } : {}),
  };
}

/** 记忆规模上限:超出后最旧的 episode 先被挤掉,决定与偏好保留到最后。 */
export const MEMORY_CAP = 200;
