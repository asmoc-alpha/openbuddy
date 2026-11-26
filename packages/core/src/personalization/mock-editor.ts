import type { ProposalResult } from "../types/personalization";
import type { ValidationContext } from "../types/validation";
import type { Agent, Workspace } from "../types/workspace";

import {
  AGENT_INTENT_PATTERNS,
  ACCENT_TRIGGER,
  DENSITY_TRIGGER,
  MOCK_INTENT_EXAMPLES,
  MOCK_INTENT_HELP,
  RENAME_PATTERNS,
} from "./mock-intent-catalog";
import { buildProposalFromNext, failure } from "./proposal-from-next";
import { findColorInText, findDensityInText } from "./settings-validation";

export interface WorkspaceEditorInput {
  current: Workspace;
  intent: string;
  context: ValidationContext;
  instanceId?: string;
  now?: string;
}

export interface WorkspaceEditor {
  readonly kind: string;
  propose(input: WorkspaceEditorInput): ProposalResult;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function uniqueAgentId(workspace: Workspace, displayName: string): string {
  const slug = slugify(displayName);
  const root = slug.length > 0 ? `agent-${slug}` : "agent-custom";
  let candidate = root;
  let suffix = 2;
  while (workspace.agents.some((agent) => agent.id === candidate)) {
    candidate = `${root}-${suffix}`;
    suffix += 1;
  }
  return candidate;
}

function findAgentName(intent: string): string | null {
  for (const pattern of AGENT_INTENT_PATTERNS) {
    const match = pattern.exec(intent);
    const name = match?.[1]?.trim();
    if (name) return name;
  }
  return null;
}

function findNewTitle(intent: string): string | null {
  for (const pattern of RENAME_PATTERNS) {
    const match = pattern.exec(intent);
    const title = match?.[1]?.trim();
    if (title) return title;
  }
  return null;
}

function createAgent(workspace: Workspace, displayName: string): Agent {
  const name = /agent$/i.test(displayName)
    ? displayName
    : `${displayName} Agent`;
  return {
    id: uniqueAgentId(workspace, displayName),
    name,
    model: "glm-4.7",
    systemPrompt: `你是${name}。遵循工作台的授权范围,只做被分派的任务。`,
    tools: [],
    limits: { approval: "ask", maxCostPerTask: 0.5 },
  };
}

/**
 * Deterministic, zero-LLM editor used for the M1 personalization closure.
 * It never guesses: unsupported intents return a typed error.
 */
export class MockWorkspaceEditor implements WorkspaceEditor {
  readonly kind = "mock";

  propose(input: WorkspaceEditorInput): ProposalResult {
    const intent = input.intent.trim();
    if (intent.length === 0) {
      return failure("missing-argument", "请输入改造意图");
    }

    const next = structuredClone(input.current);
    const summaries: string[] = [];

    const colorInIntent = findColorInText(intent);
    // Bare color words only count when the sentence is a color command, so a
    // rename like「改名为蓝色办公室」is not mistaken for a theme change.
    const looksLikeColorCommand =
      colorInIntent !== null &&
      /换|改|变|设置|主题/.test(intent) &&
      !/改名|重命名|名字/.test(intent);
    const accentRequested =
      ACCENT_TRIGGER.test(intent) || looksLikeColorCommand;
    const densityRequested = DENSITY_TRIGGER.test(intent);

    if (accentRequested) {
      const accentColor = colorInIntent;
      if (!accentColor) {
        return failure(
          "missing-argument",
          "请给出颜色,例如「把主题色改成 #0ea5e9」或「换成蓝色」",
        );
      }
      next.settings = { ...next.settings, accentColor };
      summaries.push(`主题色 → ${accentColor}`);
    }

    if (densityRequested) {
      const density = findDensityInText(intent);
      if (!density) {
        return failure(
          "missing-argument",
          "请说明「紧凑一点」或「舒适一点」",
        );
      }
      next.settings = { ...next.settings, density };
      summaries.push(`密度 → ${density}`);
    }

    const agentName = findAgentName(intent);
    const newTitle = findNewTitle(intent);
    const hasSettings = accentRequested || densityRequested;

    if (hasSettings && (agentName || newTitle)) {
      return failure(
        "intent-unmatched",
        "一次只支持一类改造:设置、加 Agent 或改名请分开说",
      );
    }
    if (agentName && newTitle) {
      return failure("intent-unmatched", "一次只支持一类改造,请分开执行");
    }

    if (!hasSettings && !agentName && !newTitle) {
      return failure(
        "intent-unmatched",
        `未识别该意图。${MOCK_INTENT_HELP} 示例:${MOCK_INTENT_EXAMPLES.join(" / ")}`,
      );
    }

    if (agentName) {
      next.agents = [...next.agents, createAgent(next, agentName)];
      summaries.push(`新增 Agent「${agentName}」`);
    }

    if (newTitle) {
      if (newTitle.length > 80) {
        return failure("invalid-settings", "工作台名称最长 80 个字符");
      }
      next.title = newTitle;
      summaries.push(`名称 → ${newTitle}`);
    }

    return buildProposalFromNext({
      current: input.current,
      next,
      source: "ai",
      intent,
      context: input.context,
      summary: summaries.join(";"),
      instanceId: input.instanceId,
      now: input.now,
    });
  }
}

export const mockWorkspaceEditor = new MockWorkspaceEditor();
