import type {
  ApprovalRequest,
  ArtifactRef,
  HarnessAgent,
  HarnessSnapshot,
  RunEntry,
  TaskRecord,
  TaskRun,
  TaskStatus,
} from "@openbuddy/core";

import {
  approveLiveTask,
  assignLiveTask,
  cancelLiveTask,
  createLiveTask,
  isLiveWorkspace,
  liveSnapshot,
  liveTaskRun,
  type HarnessError,
  type HarnessResult,
  type LiveTaskInput,
} from "./agents/live-harness.server";
import { resolveWorkingDirectory } from "./agents/settings.server";

export type { HarnessError, HarnessResult };

const APPROVAL_AT_MS = 6000;
const POST_APPROVAL_DONE_MS = 2500;
const NO_APPROVAL_DONE_MS = 9000;

interface Simulation {
  startedAt: number;
  approvalRequired: boolean;
  approvedAt?: number;
  changeRequestedAt?: number;
  cancelledAt?: number;
}

interface StoredTask extends TaskRecord {
  approvalRequest?: ApprovalRequest;
}

interface WorkspaceHarness {
  workspaceId: string;
  tasks: Map<string, StoredTask>;
  simulations: Map<string, Simulation>;
  agents: HarnessAgent[];
  flavor: HarnessFlavor;
}

/**
 * M0 mock: the harness cannot read the workspace definition yet, so the demo
 * domain is inferred from the workspace id. `daily-office-v1` / `light-office`
 * get office tasks and office transcripts; everything else keeps the coding
 * war-room seed.
 */
type HarnessFlavor = "coding" | "office";

function flavorFor(workspaceId: string): HarnessFlavor {
  return /(^|[-_/])(office|daily)/i.test(workspaceId) ? "office" : "coding";
}

interface HarnessGlobals {
  workspaces?: Map<string, WorkspaceHarness>;
}

const holder = globalThis as unknown as {
  __openbuddyHarness?: HarnessGlobals;
};

function harnesses(): Map<string, WorkspaceHarness> {
  const globals = (holder.__openbuddyHarness ??= {});
  globals.workspaces ??= new Map();
  return globals.workspaces;
}

const HARNESS_AGENTS: HarnessAgent[] = [
  {
    id: "openbuddy",
    name: "OpenBuddy",
    kind: "internal",
    health: "ok",
    capabilities: ["code-change", "review", "docs"],
    description: "平台内置 Agent",
  },
  {
    id: "reviewer",
    name: "评审 Agent",
    kind: "internal",
    health: "ok",
    capabilities: ["review"],
    description: "工作台内只读评审 Agent",
  },
  {
    id: "claude-code",
    name: "Claude Code",
    kind: "external",
    connectorId: "local-claude-code",
    connectorType: "claude-code-cli",
    health: "ok",
    capabilities: ["code-change", "review", "shell", "docs"],
    description: "本机 Claude Code(模拟连接)",
  },
  {
    id: "codex",
    name: "Codex",
    kind: "external",
    connectorId: "local-codex",
    connectorType: "local-cli",
    health: "ok",
    capabilities: ["code-change", "docs"],
    description: "本机 Codex(模拟连接)",
  },
  {
    id: "remote-reviewer",
    name: "远端评审 Agent",
    kind: "external",
    connectorId: "remote-reviewer",
    connectorType: "http-a2a",
    health: "offline",
    capabilities: ["review"],
    description: "模拟的离线远端 Agent",
  },
];

export const HARNESS_AGENT_IDS = HARNESS_AGENTS.map((agent) => agent.id);

function iso(at: number): string {
  return new Date(at).toISOString();
}

function makeTask(
  workspaceId: string,
  input: {
    id: string;
    title: string;
    taskType: string;
    status: TaskStatus;
    assigneeAgentId?: string;
    createdAt: number;
    updatedAt: number;
  },
): StoredTask {
  return {
    id: input.id,
    workspaceId,
    title: input.title,
    taskType: input.taskType,
    status: input.status,
    ...(input.assigneeAgentId
      ? { assigneeAgentId: input.assigneeAgentId }
      : {}),
    entityRefs: [],
    createdAt: iso(input.createdAt),
    updatedAt: iso(input.updatedAt),
    provenance: { requestedBy: "user" },
  };
}

function codingSeedTasks(workspaceId: string, now: number): StoredTask[] {
  return [
    makeTask(workspaceId, {
      id: "t-fix-lint",
      title: "修复 login lint",
      taskType: "code-change",
      status: "running",
      assigneeAgentId: "claude-code",
      createdAt: now - 120_000,
      updatedAt: now - 2_000,
    }),
    makeTask(workspaceId, {
      id: "t-review-pr",
      title: "评审 PR #42",
      taskType: "review",
      status: "running",
      assigneeAgentId: "reviewer",
      createdAt: now - 300_000,
      updatedAt: now - 4_000,
    }),
    makeTask(workspaceId, {
      id: "t-update-docs",
      title: "更新 API 文档",
      taskType: "docs",
      status: "queued",
      createdAt: now - 600_000,
      updatedAt: now - 600_000,
    }),
    makeTask(workspaceId, {
      id: "t-refactor-billing",
      title: "重构支付模块",
      taskType: "code-change",
      status: "done",
      assigneeAgentId: "codex",
      createdAt: now - 86_400_000,
      updatedAt: now - 7_200_000,
    }),
    makeTask(workspaceId, {
      id: "t-clean-branches",
      title: "清理旧分支",
      taskType: "chore",
      status: "cancelled",
      createdAt: now - 172_800_000,
      updatedAt: now - 150_000_000,
    }),
    makeTask(workspaceId, {
      id: "t-weekly-report",
      title: "整理本周周报",
      taskType: "docs",
      status: "queued",
      createdAt: now - 1_800_000,
      updatedAt: now - 1_800_000,
    }),
  ];
}

function officeSeedTasks(workspaceId: string, now: number): StoredTask[] {
  return [
    makeTask(workspaceId, {
      id: "t-deck-polish",
      title: "把季度汇报 PPT 按品牌规范重排",
      taskType: "docs",
      status: "running",
      assigneeAgentId: "openbuddy",
      createdAt: now - 180_000,
      updatedAt: now - 2_000,
    }),
    makeTask(workspaceId, {
      id: "t-minutes",
      title: "整理上午会议纪要",
      taskType: "docs",
      status: "queued",
      createdAt: now - 1_500_000,
      updatedAt: now - 1_500_000,
    }),
    makeTask(workspaceId, {
      id: "t-contract",
      title: "比对合同第 3、4 版差异",
      taskType: "review",
      status: "queued",
      createdAt: now - 1_200_000,
      updatedAt: now - 1_200_000,
    }),
    makeTask(workspaceId, {
      id: "t-weekly-report",
      title: "写周报初稿",
      taskType: "docs",
      status: "queued",
      createdAt: now - 900_000,
      updatedAt: now - 900_000,
    }),
    makeTask(workspaceId, {
      id: "t-archive",
      title: "归档上周文档",
      taskType: "docs",
      status: "done",
      assigneeAgentId: "openbuddy",
      createdAt: now - 90_000_000,
      updatedAt: now - 86_000_000,
    }),
  ];
}

function seed(workspaceId: string): WorkspaceHarness {
  const now = Date.now();
  const flavor = flavorFor(workspaceId);
  const taskList =
    flavor === "office"
      ? officeSeedTasks(workspaceId, now)
      : codingSeedTasks(workspaceId, now);

  const harness: WorkspaceHarness = {
    workspaceId,
    tasks: new Map(taskList.map((task) => [task.id, task])),
    simulations: new Map(),
    agents: HARNESS_AGENTS.map((agent) => ({ ...agent })),
    flavor,
  };

  if (flavor === "office") {
    harness.simulations.set("t-deck-polish", {
      startedAt: now - 2_000,
      approvalRequired: false,
    });
  } else {
    harness.simulations.set("t-fix-lint", {
      startedAt: now - 2_000,
      approvalRequired: true,
    });
    harness.simulations.set("t-review-pr", {
      startedAt: now - 4_000,
      approvalRequired: false,
    });
  }
  return harness;
}

function ensureHarness(workspaceId: string): WorkspaceHarness {
  const all = harnesses();
  const existing = all.get(workspaceId);
  if (existing) {
    // Demo loop: the office seed is a single short run, and the mock has no
    // queue behind it. Once nothing is in flight, start a fresh run so the
    // progress surface is still observable when you come back to the page.
    if (existing.flavor === "office" && nothingInFlight(existing)) {
      const fresh = seed(workspaceId);
      all.set(workspaceId, fresh);
      return fresh;
    }
    return existing;
  }
  const created = seed(workspaceId);
  all.set(workspaceId, created);
  return created;
}

function nothingInFlight(harness: WorkspaceHarness): boolean {
  const now = Date.now();
  return [...harness.tasks.values()].every((task) => {
    const state = statusFor(task, harness.simulations.get(task.id), now);
    return state !== "running" && state !== "waiting-approval";
  });
}

function taskAgent(harness: WorkspaceHarness, task: StoredTask): HarnessAgent | null {
  if (!task.assigneeAgentId) return null;
  return (
    harness.agents.find((agent) => agent.id === task.assigneeAgentId) ?? null
  );
}

function statusFor(
  task: StoredTask,
  simulation: Simulation | undefined,
  now: number,
): TaskStatus {
  if (
    task.status === "done" ||
    task.status === "failed" ||
    task.status === "cancelled"
  ) {
    return task.status;
  }
  if (!simulation) return task.status;
  if (simulation.cancelledAt) return "cancelled";
  // An approval given after a requested change answers that change.
  const changedAt = simulation.changeRequestedAt ?? 0;
  if (simulation.approvedAt && simulation.approvedAt >= changedAt) {
    return now - simulation.approvedAt >= POST_APPROVAL_DONE_MS
      ? "done"
      : "running";
  }
  if (changedAt) return "waiting-approval";
  if (simulation.approvalRequired) {
    return now - simulation.startedAt >= APPROVAL_AT_MS
      ? "waiting-approval"
      : "running";
  }
  return now - simulation.startedAt >= NO_APPROVAL_DONE_MS ? "done" : "running";
}

function approvalRequest(task: StoredTask, flavor: HarnessFlavor): ApprovalRequest {
  return {
    id: `${task.id}-approval`,
    summary:
      flavor === "office"
        ? "OpenBuddy 准备改写 3 页版式并把 PDF 导出到 docs/"
        : task.assigneeAgentId === "codex"
          ? "Codex 准备写入 1 个文件并运行测试"
          : "Claude Code 准备写入 2 个文件并运行 lint",
    risk: "write",
    details: { taskId: task.id },
  };
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never;

type RunEntryBody = DistributiveOmit<RunEntry, "seq" | "at">;

interface TimelineEntry {
  offset: number;
  entry: RunEntryBody;
}

function officePreApprovalTimeline(): TimelineEntry[] {
  const deck = "docs/2026/季度汇报-初稿.pptx";
  return [
    {
      offset: 0,
      entry: {
        type: "message",
        role: "assistant",
        text: "我先读一下这份汇报和品牌素材库。",
      },
    },
    {
      offset: 800,
      entry: {
        type: "tool-call",
        callId: "call-1",
        name: "read_file",
        input: { path: deck },
      },
    },
    {
      offset: 1600,
      entry: {
        type: "tool-result",
        callId: "call-1",
        ok: true,
        output: "读取 24 页",
      },
    },
    {
      offset: 2600,
      entry: {
        type: "terminal",
        stream: "stdout",
        text: "$ office render --check\n⚠ 4 页版式不一致(标题层级 / 配色)",
      },
    },
    {
      offset: 3800,
      entry: {
        type: "message",
        role: "assistant",
        text: "按品牌素材库统一字体与配色,内容不动。",
      },
    },
    {
      offset: 5000,
      entry: {
        type: "diff",
        path: deck,
        patch: "@@ 第 4-7 页 @@\n-标题 28pt · #333333\n+标题 24pt · #1F4E79",
      },
    },
    {
      offset: 6000,
      entry: {
        type: "message",
        role: "assistant",
        text: "改完了,准备写回文件。",
      },
    },
  ];
}

function officePostApprovalTimeline(task: StoredTask): TimelineEntry[] {
  return [
    {
      offset: 0,
      entry: {
        type: "message",
        role: "assistant",
        text: "写回文件,并把 PDF 导到同一个目录。",
      },
    },
    {
      offset: 900,
      entry: {
        type: "terminal",
        stream: "stdout",
        text: "$ office export --format pdf\n✓ 24 页已写回 · PDF 导出完成",
      },
    },
    {
      offset: 1600,
      entry: {
        type: "artifact",
        artifact: {
          id: `${task.id}-deck`,
          kind: "file",
          path: "docs/2026/季度汇报-初稿.pptx",
          taskId: task.id,
          provenance: "internal/openbuddy",
        },
      },
    },
    {
      offset: 2200,
      entry: { type: "cost", amount: 0.35, unit: "USD" },
    },
    {
      offset: POST_APPROVAL_DONE_MS,
      entry: { type: "status", state: "done" },
    },
  ];
}

function preApprovalTimeline(
  task: StoredTask,
  flavor: HarnessFlavor,
): TimelineEntry[] {
  if (flavor === "office") return officePreApprovalTimeline();
  const file =
    task.assigneeAgentId === "codex" ? "src/auth/login.tsx" : "src/auth/login.ts";
  return [
    {
      offset: 0,
      entry: {
        type: "message",
        role: "assistant",
        text: "我先读一下报错和相关文件。",
      },
    },
    {
      offset: 800,
      entry: {
        type: "tool-call",
        callId: "call-1",
        name: "read_file",
        input: { path: file },
      },
    },
    {
      offset: 1600,
      entry: {
        type: "tool-result",
        callId: "call-1",
        ok: true,
        output: "读取 84 行",
      },
    },
    {
      offset: 2600,
      entry: {
        type: "terminal",
        stream: "stdout",
        text: "$ pnpm lint\n✖ 3 problems (3 errors, 0 warnings)",
      },
    },
    {
      offset: 3800,
      entry: {
        type: "message",
        role: "assistant",
        text: "定位到 3 处未使用变量,修复后内容不变。",
      },
    },
    {
      offset: 5000,
      entry: {
        type: "diff",
        path: file,
        patch: "@@ -12,7 +12,7 @@\n-const unused = loadLegacy();\n+const session = createSession();",
      },
    },
    {
      offset: 6000,
      entry: {
        type: "message",
        role: "assistant",
        text: "修改完成,准备写入文件。",
      },
    },
  ];
}

function postApprovalTimeline(
  task: StoredTask,
  flavor: HarnessFlavor,
): TimelineEntry[] {
  if (flavor === "office") return officePostApprovalTimeline(task);
  const file =
    task.assigneeAgentId === "codex" ? "src/auth/login.tsx" : "src/auth/login.ts";
  const artifact = (): ArtifactRef => ({
    id: `${task.id}-artifact`,
    kind: "diff",
    path: file,
    taskId: task.id,
    provenance: `external/${task.assigneeAgentId ?? "agent"}`,
  });
  return [
    {
      offset: 0,
      entry: {
        type: "message",
        role: "assistant",
        text: "已获批准,写入文件并验证。",
      },
    },
    {
      offset: 900,
      entry: {
        type: "terminal",
        stream: "stdout",
        text: "$ pnpm lint\n✓ 0 problems",
      },
    },
    {
      offset: 1600,
      entry: { type: "artifact", artifact: artifact() },
    },
    {
      offset: 2200,
      entry: { type: "cost", amount: 0.12, unit: "USD" },
    },
    {
      offset: POST_APPROVAL_DONE_MS,
      entry: { type: "status", state: "done" },
    },
  ];
}

function withSeq(
  task: StoredTask,
  timeline: TimelineEntry[],
  startedAt: number,
  now: number,
): RunEntry[] {
  const entries: RunEntry[] = [];
  for (const item of timeline) {
    const at = startedAt + item.offset;
    if (at > now) continue;
    entries.push({
      ...item.entry,
      seq: entries.length + 1,
      at: iso(at),
    } as RunEntry);
  }
  return entries;
}

function computeRun(
  harness: WorkspaceHarness,
  task: StoredTask,
  now: number,
): TaskRun {
  const simulation = harness.simulations.get(task.id);
  const state = statusFor(task, simulation, now);
  task.status = state;
  task.updatedAt = iso(now);

  const agent = taskAgent(harness, task);
  const connectorType = agent?.connectorType ?? "internal";
  const agentId = task.assigneeAgentId ?? "unassigned";

  if (!simulation) {
    const entries: RunEntry[] =
      state === "done"
        ? [
            {
              seq: 1,
              at: task.updatedAt,
              type: "message",
              role: "assistant",
              text: "任务已完成,产物已采纳。",
            },
          ]
        : [];
    return {
      taskId: task.id,
      agentId,
      connectorType,
      state,
      entries,
      artifacts: [],
      lastSeq: entries.length,
    };
  }

  const startedAt = simulation.startedAt;
  const pre = preApprovalTimeline(task, harness.flavor);
  let entries = withSeq(task, pre, startedAt, now);

  if (simulation.cancelledAt) {
    entries.push({
      seq: entries.length + 1,
      at: iso(simulation.cancelledAt),
      type: "status",
      state: "cancelled",
    });
  } else if (simulation.approvedAt) {
    entries = entries.concat(
      withSeq(
        task,
        postApprovalTimeline(task, harness.flavor),
        simulation.approvedAt,
        now,
      ),
    );
  } else if (simulation.changeRequestedAt) {
    entries.push({
      seq: entries.length + 1,
      at: iso(simulation.changeRequestedAt),
      type: "message",
      role: "user",
      text:
        harness.flavor === "office"
          ? "先别写回,版式再保守一点。"
          : "先别写入,把它改成可配置的。",
    });
    entries.push({
      seq: entries.length + 1,
      at: iso(simulation.changeRequestedAt + 1000),
      type: "approval",
      request: approvalRequest(task, harness.flavor),
    });
  } else if (simulation.approvalRequired && now - startedAt >= APPROVAL_AT_MS) {
    entries.push({
      seq: entries.length + 1,
      at: iso(startedAt + APPROVAL_AT_MS),
      type: "approval",
      request: approvalRequest(task, harness.flavor),
    });
  } else if (!simulation.approvalRequired) {
    const post = postApprovalTimeline(task, harness.flavor).map((item) => ({
      ...item,
      offset: item.offset + NO_APPROVAL_DONE_MS - POST_APPROVAL_DONE_MS,
    }));
    entries = entries.concat(withSeq(task, post, startedAt, now));
  }

  // One run, one sequence: what happens after an approval continues the
  // transcript instead of starting it over.
  entries = entries.map((entry, index) => ({
    ...entry,
    seq: index + 1,
  })) as RunEntry[];

  const artifacts = entries
    .filter(
      (entry): entry is Extract<RunEntry, { type: "artifact" }> =>
        entry.type === "artifact",
    )
    .map((entry) => entry.artifact);

  return {
    taskId: task.id,
    agentId,
    connectorType,
    state,
    entries,
    artifacts,
    lastSeq: entries.length,
  };
}

function cloneTask(task: StoredTask): TaskRecord {
  const record = structuredClone(task);
  delete record.approvalRequest;
  return record;
}

/**
 * A workbench with a working directory is live: its tasks are real and go to
 * the local Claude Code. Any other workbench shows the built-in sample.
 */
export function getHarnessSnapshot(workspaceId: string): HarnessSnapshot {
  const liveDirectory = resolveWorkingDirectory(workspaceId);
  if (liveDirectory) return liveSnapshot(workspaceId, liveDirectory);
  const harness = ensureHarness(workspaceId);
  const now = Date.now();
  const tasks = [...harness.tasks.values()].map((task) => {
    task.status = statusFor(task, harness.simulations.get(task.id), now);
    task.updatedAt = iso(now);
    return cloneTask(task);
  });

  const order: Record<TaskStatus, number> = {
    running: 0,
    "waiting-approval": 1,
    assigned: 2,
    queued: 3,
    failed: 4,
    done: 5,
    cancelled: 6,
  };
  tasks.sort(
    (left, right) =>
      order[left.status] - order[right.status] ||
      right.updatedAt.localeCompare(left.updatedAt),
  );

  return {
    workspaceId,
    tasks,
    agents: harness.agents.map((agent) => ({ ...agent })),
    mode: "demo",
    workingDirectory: null,
  };
}

function failure(code: HarnessError["code"], message: string): HarnessResult<never> {
  return {
    ok: false,
    error: {
      code,
      message,
      status: code === "not-found" ? 404 : code === "conflict" ? 409 : 400,
    },
  };
}

export function getTaskRun(
  workspaceId: string,
  taskId: string,
  sinceSeq = 0,
): HarnessResult<TaskRun> {
  if (isLiveWorkspace(workspaceId)) return liveTaskRun(workspaceId, taskId, sinceSeq);
  const harness = ensureHarness(workspaceId);
  const task = harness.tasks.get(taskId);
  if (!task) return failure("not-found", `任务 ${taskId} 不存在`);
  const run = computeRun(harness, task, Date.now());
  return {
    ok: true,
    value: {
      ...run,
      entries: run.entries.filter((entry) => entry.seq > sinceSeq),
    },
  };
}

export function assignTask(
  workspaceId: string,
  taskId: string,
  agentId: string,
): HarnessResult<TaskRecord> {
  if (isLiveWorkspace(workspaceId)) {
    return assignLiveTask(workspaceId, taskId, agentId);
  }
  const harness = ensureHarness(workspaceId);
  const task = harness.tasks.get(taskId);
  if (!task) return failure("not-found", `任务 ${taskId} 不存在`);
  if (task.status !== "queued") {
    return failure("conflict", "只有未分派的任务可以手动分配");
  }

  const agent = harness.agents.find((candidate) => candidate.id === agentId);
  if (!agent) return failure("not-found", `Agent ${agentId} 不存在`);
  if (agent.health !== "ok") {
    return failure("conflict", `${agent.name} 当前离线`);
  }
  if (!agent.capabilities.includes(task.taskType)) {
    return failure(
      "conflict",
      `${agent.name} 不支持任务类型 ${task.taskType}`,
    );
  }

  const now = Date.now();
  task.assigneeAgentId = agentId;
  task.status = "running";
  task.updatedAt = iso(now);
  harness.simulations.set(taskId, {
    startedAt: now,
    approvalRequired: true,
  });
  return { ok: true, value: cloneTask(task) };
}

export function cancelTask(
  workspaceId: string,
  taskId: string,
): HarnessResult<TaskRecord> {
  if (isLiveWorkspace(workspaceId)) return cancelLiveTask(workspaceId, taskId);
  const harness = ensureHarness(workspaceId);
  const task = harness.tasks.get(taskId);
  if (!task) return failure("not-found", `任务 ${taskId} 不存在`);
  if (task.status === "done" || task.status === "cancelled") {
    return failure("conflict", "任务已经结束");
  }
  const now = Date.now();
  const simulation = harness.simulations.get(taskId);
  if (simulation) simulation.cancelledAt = now;
  task.status = "cancelled";
  task.updatedAt = iso(now);
  return { ok: true, value: cloneTask(task) };
}

/**
 * `note` is what the person said with their decision; only a live workbench
 * has an agent that can be told.
 */
export function approveTask(
  workspaceId: string,
  taskId: string,
  decision: "approve" | "request-change",
  note = "",
): HarnessResult<TaskRecord> {
  if (isLiveWorkspace(workspaceId)) {
    return approveLiveTask(workspaceId, taskId, decision, note);
  }
  const harness = ensureHarness(workspaceId);
  const task = harness.tasks.get(taskId);
  if (!task) return failure("not-found", `任务 ${taskId} 不存在`);
  const simulation = harness.simulations.get(taskId);
  if (!simulation || task.status !== "waiting-approval") {
    return failure("conflict", "任务当前不在等待审批状态");
  }

  const now = Date.now();
  if (decision === "approve") {
    simulation.approvedAt = now;
    task.status = "running";
  } else {
    simulation.changeRequestedAt = now;
    task.status = "waiting-approval";
  }
  task.updatedAt = iso(now);
  return { ok: true, value: cloneTask(task) };
}

/** Starts a task for a real agent. The sample has fixed tasks and takes none. */
export function createTask(
  workspaceId: string,
  input: LiveTaskInput,
): HarnessResult<TaskRecord> {
  const liveDirectory = resolveWorkingDirectory(workspaceId);
  if (!liveDirectory) {
    return failure(
      "conflict",
      "这个工作台还没有设置工作目录,它的任务只是演示数据。先在右上角「更多」里设置工作目录。",
    );
  }
  return createLiveTask(workspaceId, liveDirectory, input);
}
