/**
 * 超级 Agent 的行动协议解析:模型每轮输出一个 JSON 对象
 * {say, actions, remember};这里只做解析与修剪,不含任何 IO。
 */

export interface BuddyAction {
  tool: string;
  args: Record<string, unknown>;
}

/** 每一轮最多执行的行动数;超过部分由下一轮继续。 */
export const ACTIONS_PER_ROUND = 5;

export interface BuddyRound {
  say: string;
  actions: BuddyAction[];
  remember?: { kind: string; text: string; tags?: string[] }[];
}

export function parseBuddyRound(text: string): { round: BuddyRound } | { error: string } {
  let parsedJson: unknown = text;
  try {
    parsedJson = JSON.parse(text);
  } catch {
    // 容忍 ```json 包裹
    const match = text.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (match?.[1]) {
      try {
        parsedJson = JSON.parse(match[1]);
      } catch {
        return { error: "输出不是合法 JSON" };
      }
    } else {
      return { error: "输出不是合法 JSON" };
    }
  }
  if (typeof parsedJson !== "object" || parsedJson === null) {
    return { error: "输出必须是 JSON 对象" };
  }
  const raw = parsedJson as Record<string, unknown>;
  const say = typeof raw.say === "string" ? raw.say : "";
  const actions: BuddyAction[] = [];
  if (Array.isArray(raw.actions)) {
    for (const item of raw.actions.slice(0, ACTIONS_PER_ROUND)) {
      if (
        typeof item === "object" &&
        item !== null &&
        typeof (item as BuddyAction).tool === "string"
      ) {
        actions.push({
          tool: (item as BuddyAction).tool,
          args:
            typeof (item as BuddyAction).args === "object" &&
            (item as BuddyAction).args !== null
              ? ((item as BuddyAction).args as Record<string, unknown>)
              : {},
        });
      }
    }
  }
  const remember: BuddyRound["remember"] = [];
  if (Array.isArray(raw.remember)) {
    for (const item of raw.remember.slice(0, 3)) {
      if (
        typeof item === "object" &&
        item !== null &&
        typeof (item as { text?: unknown }).text === "string"
      ) {
        const entry = item as { kind?: unknown; text?: unknown; tags?: unknown };
        remember.push({
          kind: typeof entry.kind === "string" ? entry.kind : "fact",
          text: entry.text as string,
          ...(Array.isArray(entry.tags) ? { tags: entry.tags.filter((t): t is string => typeof t === "string") } : {}),
        });
      }
    }
  }
  return { round: { say, actions, ...(remember.length > 0 ? { remember } : {}) } };
}
