import { execFile } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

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

import { dataRoot } from "../templates.server";
import { appendMemoryNote } from "../buddy/memory.server";
import {
  CLAUDE_CODE_NOT_INSTALLED,
  claudeCodeStatus,
  describeClaudeCode,
  runClaudeCode,
  type ConnectorEvent,
  type Phase,
} from "./claude-code.server";
import { pathRules, resolveWorkingDirectory } from "./settings.server";

/**
 * Tasks that a real agent carries out.
 *
 * A workbench whose working directory is set is live: its tasks are kept on
 * disk and handed to the local Claude Code. The flow is the one the demo
 * always pretended to have —
 *
 *   new → reading (read-only) → waiting for a person → executing → done
 *
 * — except that here nothing is written until the person approves, and that
 * is enforced by what the agent is given, not by what it was told.
 */

export const CLAUDE_CODE_AGENT_ID = "claude-code";
const CONNECTOR_ID = "local-claude-code";
const CONNECTOR_TYPE = "claude-code-cli";

const MAX_TITLE = 200;
const MAX_DETAILS = 4000;
const MAX_ENTRIES = 600;
/** How many agents may be working at once in one workbench. */
const MAX_CONCURRENT = 2;
const SAVE_DELAY_MS = 250;
const WORKSPACE_ID = /^[a-z][a-z0-9-]*$/;

export interface LiveTaskInput {
  title?: unknown;
  details?: unknown;
}

interface LiveTask {
  record: TaskRecord;
  /** What the person asked for, in their words. */
  details: string;
  workingDirectory: string;
  phase: Phase | null;
  sessionId: string | null;
  model: string | null;
  entries: RunEntry[];
  artifacts: ArtifactRef[];
  /** Set while a person's decision is awaited. */
  approval?: ApprovalRequest;
  costUsd: number;
}

interface StoredWorkspace {
  tasks: LiveTask[];
}

interface LiveWorkspace {
  tasks: Map<string, LiveTask>;
  running: Set<string>;
  controllers: Map<string, AbortController>;
  saveTimer: NodeJS.Timeout | null;
}

export interface HarnessError {
  code: "not-found" | "invalid" | "conflict" | "unavailable";
  message: string;
  status: number;
}

export type HarnessResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: HarnessError };

function failure(code: HarnessError["code"], message: string): HarnessResult<never> {
  return {
    ok: false,
    error: {
      code,
      message,
      status:
        code === "not-found" ? 404 : code === "conflict" ? 409 : code === "unavailable" ? 503 : 400,
    },
  };
}

const STATUS_ORDER: Record<TaskStatus, number> = {
  running: 0,
  "waiting-approval": 1,
  assigned: 2,
  queued: 3,
  failed: 4,
  done: 5,
  cancelled: 6,
};

// ---------------------------------------------------------------------------
// Storage: one file per workbench under <dataRoot>/tasks/
// ---------------------------------------------------------------------------

interface Globals {
  liveWorkspaces?: Map<string, LiveWorkspace>;
}

const holder = globalThis as unknown as Globals;

function tasksDirectory(): string {
  return path.join(dataRoot(), "tasks");
}

function tasksFile(workspaceId: string): string {
  return path.join(tasksDirectory(), `${workspaceId}.json`);
}

/**
 * Forgets a workbench's live tasks: the in-memory state is dropped and the
 * file is handed back to be moved aside with the rest of the workbench.
 */
export function releaseLiveTasks(workspaceId: string): string | null {
  (holder.liveWorkspaces ??= new Map()).delete(workspaceId);
  const file = tasksFile(workspaceId);
  return existsSync(file) ? file : null;
}

function load(workspaceId: string): LiveWorkspace {
  const all = (holder.liveWorkspaces ??= new Map());
  const existing = all.get(workspaceId);
  if (existing) return existing;

  const workspace: LiveWorkspace = {
    tasks: new Map(),
    running: new Set(),
    controllers: new Map(),
    saveTimer: null,
  };

  const file = path.join(tasksDirectory(), `${workspaceId}.json`);
  if (existsSync(file)) {
    try {
      const parsed = JSON.parse(readFileSync(file, "utf8")) as Partial<StoredWorkspace>;
      for (const task of Array.isArray(parsed.tasks) ? parsed.tasks : []) {
        workspace.tasks.set(task.record.id, task);
      }
    } catch {
      // Unreadable: start empty rather than take the whole server down.
    }
  }

  // Whatever was mid-run when the server stopped has no process behind it any
  // more. A decision still awaited keeps: the session can be continued later.
  let interrupted = false;
  for (const task of workspace.tasks.values()) {
    if (task.record.status !== "running") continue;
    interrupted = true;
    task.phase = null;
    task.record.status = "failed";
    task.record.updatedAt = new Date().toISOString();
    task.entries.push({
      seq: task.entries.length + 1,
      at: task.record.updatedAt,
      type: "message",
      role: "assistant",
      text: "服务重启,这次运行中断了。调查阶段的结论还在,可以新建一个任务接着做。",
    });
  }
  all.set(workspaceId, workspace);
  if (interrupted) saveNow(workspaceId, workspace);
  return workspace;
}

function saveNow(workspaceId: string, workspace: LiveWorkspace): void {
  if (workspace.saveTimer) {
    clearTimeout(workspace.saveTimer);
    workspace.saveTimer = null;
  }
  const stored: StoredWorkspace = { tasks: [...workspace.tasks.values()] };
  const file = path.join(tasksDirectory(), `${workspaceId}.json`);
  mkdirSync(tasksDirectory(), { recursive: true });
  const temporary = `${file}.tmp`;
  writeFileSync(temporary, JSON.stringify(stored));
  renameSync(temporary, file);
}

/** Streamed steps arrive many times a second; the file does not need every one. */
function saveSoon(workspaceId: string, workspace: LiveWorkspace): void {
  if (workspace.saveTimer) return;
  workspace.saveTimer = setTimeout(() => saveNow(workspaceId, workspace), SAVE_DELAY_MS);
}

// ---------------------------------------------------------------------------
// The transcript
// ---------------------------------------------------------------------------

/** A transcript entry before it is given its place and time. */
type EntryBody = RunEntry extends infer Entry
  ? Entry extends RunEntry
    ? Omit<Entry, "seq" | "at">
    : never
  : never;

function push(task: LiveTask, entry: EntryBody): void {
  if (task.entries.length >= MAX_ENTRIES) {
    // Keep the beginning (what was asked) and make room in the middle.
    const cut = task.entries.findIndex(
      (existing, index) => index > 10 && existing.type !== "approval",
    );
    if (cut !== -1) task.entries.splice(cut, 1);
  }
  const at = new Date().toISOString();
  task.record.updatedAt = at;
  const seq = (task.entries.at(-1)?.seq ?? 0) + 1;
  const placed = { ...entry, seq, at } as RunEntry;
  task.entries.push(placed);
}

function say(task: LiveTask, role: "assistant" | "user", text: string): void {
  push(task, { type: "message", role, text });
}

/**
 * An approval that has been decided on leaves the transcript: the plan stays
 * above as something the agent said, the decision becomes something the
 * person said. A cancelled task keeps the plan only.
 */
function retireApproval(
  task: LiveTask,
  decision: "approve" | "request-change" | null,
  note: string,
): void {
  const index = task.entries.map((entry) => entry.type).lastIndexOf("approval");
  if (index === -1) return;
  const entry = task.entries[index];
  if (entry.type !== "approval") return;
  task.entries.splice(index, 1);
  if (!decision) return;
  const decided = decision === "approve" ? "批准执行" : "要求先修改方案";
  say(task, "user", note.trim() ? `${decided}:${note.trim()}` : decided);
}

function onConnectorEvent(task: LiveTask, event: ConnectorEvent): void {
  switch (event.type) {
    case "session":
      task.model = event.model;
      return;
    case "message":
      say(task, "assistant", event.text);
      return;
    case "terminal":
      push(task, { type: "terminal", stream: event.stream, text: event.text });
      return;
    case "tool-result":
      push(task, {
        type: "tool-result",
        callId: event.callId,
        ok: event.ok,
        output: event.output,
      });
      return;
    case "tool-call": {
      const input = event.input;
      const file = typeof input.file_path === "string" ? input.file_path : undefined;
      if (event.name === "Edit" && file) {
        const before = typeof input.old_string === "string" ? input.old_string : "";
        const after = typeof input.new_string === "string" ? input.new_string : "";
        push(task, {
          type: "diff",
          path: file,
          patch: `@@ ${file} @@\n${before.split("\n").map((line) => `-${line}`).join("\n")}\n${after
            .split("\n")
            .map((line) => `+${line}`)
            .join("\n")}`,
        });
        return;
      }
      if (event.name === "Write" && file) {
        const lines = typeof input.content === "string" ? input.content.split("\n").length : 0;
        push(task, {
          type: "tool-call",
          callId: event.callId,
          name: event.name,
          input: { file_path: file, lines },
        });
        return;
      }
      if (event.name === "Bash") {
        push(task, {
          type: "tool-call",
          callId: event.callId,
          name: event.name,
          input: {
            command: input.command,
            ...(typeof input.description === "string" ? { description: input.description } : {}),
          },
        });
        return;
      }
      push(task, {
        type: "tool-call",
        callId: event.callId,
        name: event.name,
        input: {
          ...(file ? { file_path: file } : {}),
          ...(typeof input.pattern === "string" ? { pattern: input.pattern } : {}),
        },
      });
      return;
    }
  }
}

/** What `git` says once the agent is done, if the directory is a repository. */
function gitSummary(directory: string): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(
      "git",
      ["status", "--porcelain"],
      { cwd: directory, timeout: 10_000, env: process.env },
      (error, stdout) => {
        if (error) resolve(null);
        else resolve(stdout.trim() || null);
      },
    );
  });
}

// ---------------------------------------------------------------------------
// Prompts
// ---------------------------------------------------------------------------

const READ_ONLY_PROMPT = `你正在 OpenBuddy 工作台里替用户处理一项任务。现在是「调查阶段」:你只能读取文件和搜索,不能修改任何东西,也不能执行命令。

请先把情况调查清楚,然后给出一份可以直接执行的方案,写明:
1. 你准备修改哪些文件、分别怎么改;
2. 你准备运行哪些命令;
3. 有没有需要用户先知道的风险。

这份方案会原样交给用户审批。用与任务相同的语言写。`;

const EXECUTE_PROMPT = `用户已经批准了你的方案。现在是「执行阶段」:你可以在当前目录里修改文件、运行命令。

请按方案执行,并遵守这些边界:
- 只处理当前目录及它的子目录,不要读写目录之外的内容。
- 不要执行 git commit、git push,也不要改写版本历史;改动留在工作区里,由用户决定是否提交。
- 不要安装全局依赖,不要改动系统配置。
- 做完后,简要说明你改了什么、是怎么验证的。`;

function statusOf(task: LiveTask): TaskStatus {
  return task.record.status;
}

/** What the person asked for, as the agent first hears it. */
function taskPrompt(task: LiveTask): string {
  const asked = task.details
    ? `${task.record.title}\n\n${task.details}`
    : task.record.title;
  return `${READ_ONLY_PROMPT}\n\n任务:\n${asked}`;
}

function requestChangePrompt(note: string): string {
  return `用户看了你的方案,要求先修改。请按下面的意见重新调查,并给出修订后的方案。现在仍然是只读的调查阶段:不要修改任何东西,也不要执行命令。

用户的意见:
${note.trim()}`;
}

// ---------------------------------------------------------------------------
// Running
// ---------------------------------------------------------------------------

/** OpenBuddy's own data (it holds the model key) and the credentials on this machine. */
function deniedReads(): string[] {
  // Symlinks already resolved; the rule for an absolute path starts with two slashes.
  const rules = pathRules();
  return [
    `/${rules.dataDirectory}/**`,
    `/${rules.home}/.ssh/**`,
    `/${rules.home}/.claude/.credentials.json`,
  ];
}

async function runPhase(
  workspaceId: string,
  workspace: LiveWorkspace,
  task: LiveTask,
  phase: Phase,
  prompt: string,
): Promise<void> {
  task.phase = phase;
  task.record.status = "running";
  task.approval = undefined;
  push(task, { type: "status", state: "running" });
  saveNow(workspaceId, workspace);

  const controller = new AbortController();
  workspace.controllers.set(task.record.id, controller);
  workspace.running.add(task.record.id);

  const outcome = await runClaudeCode(
    {
      phase,
      workingDirectory: task.workingDirectory,
      prompt,
      ...(task.sessionId ? { resume: task.sessionId } : {}),
      deniedReads: deniedReads(),
    },
    (event) => {
      onConnectorEvent(task, event);
      saveSoon(workspaceId, workspace);
    },
    controller.signal,
  );

  workspace.running.delete(task.record.id);
  workspace.controllers.delete(task.record.id);
  // The CLI's total carries floating-point noise; a millionth of a dollar is enough.
  const costUsd = outcome.costUsd ? Math.round(outcome.costUsd * 1e6) / 1e6 : 0;
  if (costUsd) {
    task.costUsd += costUsd;
    push(task, { type: "cost", amount: costUsd, unit: "USD" });
  }

  // cancelTask has already written the ending; leave it as it is. (Read through
  // a function: the status was "running" when this phase started, and the
  // type checker has not seen it change.)
  if (outcome.cancelled || statusOf(task) === "cancelled") {
    saveNow(workspaceId, workspace);
    pump(workspaceId, workspace);
    return;
  }

  if (!outcome.ok) {
    task.phase = null;
    task.record.status = "failed";
    say(task, "assistant", `运行中断:${outcome.error ?? "未知错误"}`);
    push(task, { type: "status", state: "failed" });
    saveNow(workspaceId, workspace);
    pump(workspaceId, workspace);
    return;
  }

  task.sessionId = outcome.sessionId ?? task.sessionId;

  if (phase === "read-only") {
    task.phase = null;
    task.record.status = "waiting-approval";
    // The plan is the last thing the agent said, right above the approval.
    // An investigation that stopped on a tool call left no plan to point at.
    const last = task.entries.findLast((entry) => entry.type !== "cost");
    const planInTranscript =
      last?.type === "message" && last.role === "assistant";
    task.approval = {
      id: `${task.record.id}-approval-${task.record.updatedAt}`,
      summary: planInTranscript
        ? last.text
        : "它调查完了,但没有写下方案。可以要求它写清楚,或者直接批准让它继续。",
      risk: "write",
      details: {
        directory: task.workingDirectory,
        model: task.model,
        planInTranscript,
      },
    };
    push(task, { type: "approval", request: task.approval });
    push(task, { type: "status", state: "waiting-approval" });
  } else {
    task.phase = null;
    task.record.status = "done";
    const changed = await gitSummary(task.workingDirectory);
    if (changed) {
      push(task, {
        type: "terminal",
        stream: "stdout",
        text: `工作区里的改动(git status):\n${changed}`,
      });
      const artifact: ArtifactRef = {
        id: `${task.record.id}-diff`,
        kind: "diff",
        path: task.workingDirectory,
        taskId: task.record.id,
        provenance: `external/${CLAUDE_CODE_AGENT_ID}`,
      };
      task.artifacts.push(artifact);
      push(task, { type: "artifact", artifact });
    }
    // 长期记忆:任务完成这件事本身跨会话可见,摘要取改动的文件清单。
    const changedFiles = task.entries
      .filter((entry) => entry.type === "diff")
      .map((entry) => (entry as { path?: string }).path ?? "")
      .filter(Boolean)
      .slice(0, 6);
    appendMemoryNote(
      dataRoot(),
      {
        kind: "episode",
        text: changedFiles.length > 0
          ? `任务「${task.record.title}」在 ${task.workingDirectory} 完成,改动:${changedFiles.join("、")}`
          : `任务「${task.record.title}」在 ${task.workingDirectory} 完成`,
        tags: ["task", "done"],
      },
      { workspaceId: workspaceId, origin: "task" },
    );
    push(task, { type: "status", state: "done" });
  }
  saveNow(workspaceId, workspace);
  pump(workspaceId, workspace);
}

/** Starts whatever is waiting, up to the limit. */
function pump(workspaceId: string, workspace: LiveWorkspace): void {
  for (const task of workspace.tasks.values()) {
    if (workspace.running.size >= MAX_CONCURRENT) return;
    if (task.record.status !== "assigned") continue;
    void runPhase(workspaceId, workspace, task, "read-only", taskPrompt(task));
  }
}

// ---------------------------------------------------------------------------
// What the routes call
// ---------------------------------------------------------------------------

export function isLiveWorkspace(workspaceId: string): boolean {
  return WORKSPACE_ID.test(workspaceId) && resolveWorkingDirectory(workspaceId) !== null;
}

function agent(): HarnessAgent {
  const status = claudeCodeStatus();
  return {
    id: CLAUDE_CODE_AGENT_ID,
    name: "Claude Code",
    kind: "external",
    connectorId: CONNECTOR_ID,
    connectorType: CONNECTOR_TYPE,
    // Not checked yet is not the same as signed out.
    health:
      status.state === "ok" ? "ok" : status.state === "unknown" ? "degraded" : "offline",
    // Any kind of task.
    capabilities: ["*"],
    ...(status.version ? { model: status.version } : {}),
    description: describeClaudeCode(status),
  };
}

export function liveSnapshot(workspaceId: string, workingDirectory: string): HarnessSnapshot {
  const workspace = load(workspaceId);
  const tasks = [...workspace.tasks.values()].map((task) => structuredClone(task.record));
  tasks.sort(
    (left, right) =>
      STATUS_ORDER[left.status] - STATUS_ORDER[right.status] ||
      right.updatedAt.localeCompare(left.updatedAt),
  );
  return {
    workspaceId,
    tasks,
    agents: [agent()],
    mode: "live",
    workingDirectory,
  };
}

export function liveTaskRun(
  workspaceId: string,
  taskId: string,
  sinceSeq = 0,
): HarnessResult<TaskRun> {
  const task = load(workspaceId).tasks.get(taskId);
  if (!task) return failure("not-found", `任务 ${taskId} 不存在`);
  const artifacts = [...task.artifacts];
  // A finished run shows what it changed, whatever phase last wrote.
  const entries = task.entries.filter((entry) => entry.seq > sinceSeq);
  return {
    ok: true,
    value: {
      taskId: task.record.id,
      agentId: CLAUDE_CODE_AGENT_ID,
      connectorType: CONNECTOR_TYPE,
      state: task.record.status,
      entries,
      artifacts,
      lastSeq: task.entries.at(-1)?.seq ?? 0,
    },
  };
}

export function createLiveTask(
  workspaceId: string,
  workingDirectory: string,
  input: LiveTaskInput,
): HarnessResult<TaskRecord> {
  const title = typeof input.title === "string" ? input.title.trim() : "";
  if (!title) return failure("invalid", "请写清楚要做什么");
  if (title.length > MAX_TITLE) return failure("invalid", `标题最长 ${MAX_TITLE} 个字符`);
  const details = typeof input.details === "string" ? input.details.trim() : "";
  if (details.length > MAX_DETAILS) {
    return failure("invalid", `说明最长 ${MAX_DETAILS} 个字符`);
  }
  const status = claudeCodeStatus();
  if (status.state === "not-installed") return failure("unavailable", CLAUDE_CODE_NOT_INSTALLED);
  if (status.state !== "ok") {
    return failure("unavailable", `Claude Code 现在不能用:${describeClaudeCode(status)}`);
  }

  const workspace = load(workspaceId);
  const now = new Date().toISOString();
  const id = `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const record: TaskRecord = {
    id,
    workspaceId,
    title,
    taskType: "code-change",
    status: "assigned",
    assigneeAgentId: CLAUDE_CODE_AGENT_ID,
    entityRefs: [],
    createdAt: now,
    updatedAt: now,
    runId: id,
    provenance: { requestedBy: "user", ...(details ? { intent: details.slice(0, 200) } : {}) },
  };
  const task: LiveTask = {
    record,
    details,
    workingDirectory,
    phase: null,
    sessionId: null,
    model: null,
    entries: [],
    artifacts: [],
    costUsd: 0,
  };
  say(task, "user", details ? `${title}\n\n${details}` : title);
  workspace.tasks.set(id, task);
  saveNow(workspaceId, workspace);
  pump(workspaceId, workspace);
  return { ok: true, value: structuredClone(record) };
}

export function assignLiveTask(
  workspaceId: string,
  taskId: string,
  agentId: string,
): HarnessResult<TaskRecord> {
  const workspace = load(workspaceId);
  const task = workspace.tasks.get(taskId);
  if (!task) return failure("not-found", `任务 ${taskId} 不存在`);
  if (agentId !== CLAUDE_CODE_AGENT_ID) return failure("not-found", `Agent ${agentId} 不存在`);
  if (task.record.status !== "queued") {
    return failure("conflict", "只有未分派的任务可以分配");
  }
  task.record.assigneeAgentId = agentId;
  task.record.status = "assigned";
  task.record.updatedAt = new Date().toISOString();
  saveNow(workspaceId, workspace);
  pump(workspaceId, workspace);
  return { ok: true, value: structuredClone(task.record) };
}

export function cancelLiveTask(workspaceId: string, taskId: string): HarnessResult<TaskRecord> {
  const workspace = load(workspaceId);
  const task = workspace.tasks.get(taskId);
  if (!task) return failure("not-found", `任务 ${taskId} 不存在`);
  if (task.record.status === "done" || task.record.status === "cancelled") {
    return failure("conflict", "任务已经结束");
  }
  if (task.approval) retireApproval(task, null, "");
  task.approval = undefined;
  task.phase = null;
  task.record.status = "cancelled";
  task.record.updatedAt = new Date().toISOString();
  push(task, { type: "status", state: "cancelled" });
  workspace.controllers.get(taskId)?.abort();
  saveNow(workspaceId, workspace);
  return { ok: true, value: structuredClone(task.record) };
}

export function approveLiveTask(
  workspaceId: string,
  taskId: string,
  decision: "approve" | "request-change",
  note: string,
): HarnessResult<TaskRecord> {
  const workspace = load(workspaceId);
  const task = workspace.tasks.get(taskId);
  if (!task) return failure("not-found", `任务 ${taskId} 不存在`);
  if (task.record.status !== "waiting-approval" || !task.approval) {
    return failure("conflict", "任务当前不在等待批准的状态");
  }
  if (note.length > MAX_DETAILS) return failure("invalid", `意见最长 ${MAX_DETAILS} 个字符`);

  if (decision === "request-change" && !note.trim()) {
    return failure("invalid", "请写清楚希望它怎么改");
  }
  if (decision === "approve" && !task.sessionId) {
    return failure("unavailable", "上一次调查的会话已经找不到了,请新建一个任务");
  }

  retireApproval(task, decision, note);
  task.record.updatedAt = new Date().toISOString();

  if (decision === "request-change") {
    void runPhase(workspaceId, workspace, task, "read-only", requestChangePrompt(note));
    return { ok: true, value: structuredClone(task.record) };
  }

  const prompt = note.trim()
    ? `${EXECUTE_PROMPT}\n\n用户的补充说明:\n${note.trim()}`
    : EXECUTE_PROMPT;
  void runPhase(workspaceId, workspace, task, "execute", prompt);
  return { ok: true, value: structuredClone(task.record) };
}
