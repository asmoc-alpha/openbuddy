import { describe, expect, it } from "vitest";

import { parseBuddyRound } from "./round";

describe("parseBuddyRound", () => {
  it("parses say + actions + remember", () => {
    const parsed = parseBuddyRound(
      JSON.stringify({
        say: "好,我来装面板",
        actions: [
          { tool: "widget_generate_install", args: { intent: "评审队列" } },
          { tool: "task_create", args: { workspaceId: "ws-1", title: "补 README" } },
        ],
        remember: [{ kind: "preference", text: "回复用中文", tags: ["lang"] }],
      }),
    );
    expect("error" in parsed).toBe(false);
    if ("error" in parsed) return;
    expect(parsed.round.say).toBe("好,我来装面板");
    expect(parsed.round.actions).toHaveLength(2);
    expect(parsed.round.actions[0]?.tool).toBe("widget_generate_install");
    expect(parsed.round.remember?.[0]?.kind).toBe("preference");
  });

  it("tolerates a fenced JSON block", () => {
    const parsed = parseBuddyRound(
      '```json\n{"say":"好了","actions":[]}\n```',
    );
    expect("error" in parsed).toBe(false);
    if (!("error" in parsed)) expect(parsed.round.say).toBe("好了");
  });

  it("drops malformed actions instead of failing the round", () => {
    const parsed = parseBuddyRound(
      JSON.stringify({
        say: "试试",
        actions: [{ tool: 42 }, "junk", { tool: "workbench_list" }],
      }),
    );
    expect("error" in parsed).toBe(false);
    if (!("error" in parsed)) {
      expect(parsed.round.actions).toHaveLength(1);
      expect(parsed.round.actions[0]?.tool).toBe("workbench_list");
    }
  });

  it("reports garbage output as an error", () => {
    const first = parseBuddyRound("我想想…");
    const second = parseBuddyRound("");
    expect("error" in first).toBe(true);
    expect("error" in second).toBe(true);
  });
});
