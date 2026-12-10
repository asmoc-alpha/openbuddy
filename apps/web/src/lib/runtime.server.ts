import { Context, Service } from "@cordisjs/core";
import type { Anthropic } from "@anthropic-ai/sdk";

import { applyCorePlugins } from "@openbuddy/core/runtime";
import { appendMemoryNote, deleteMemoryNote, listMemoryNotes } from "./buddy/memory.server";

import type { WorkspaceHarness } from "./harness.server";
import type { LiveWorkspace } from "./agents/live-harness.server";
import type { ClaudeCodeStatus } from "./agents/claude-code.server";
import type { BuddyMemoryNote } from "@openbuddy/core/client";

/**
 * 应用容器:在 core 领域容器之上,托管 Web 层自己的状态与服务——
 * AI 客户端缓存与并发槽、演示与真实任务的运行时状态、Claude Code
 * 探活缓存、长期记忆、超级 Agent。所有状态此前散落在模块级单例与
 * globalThis 挂载上,现在由容器统一持有生命周期(stop 时清理运行中的
 * 任务与计时器)。函数层(harness.server 等模块)保持原有签名,
 * 内部改为从容器取状态。
 */

// --- AI -------------------------------------------------------------------

export class AiService extends Service {
  static [Service.provide] = "ai";

  constructor(ctx: Context) {
    super(ctx, "ai", true);
  }

  private cached: { client: Anthropic; fingerprint: string } | null = null;
  busy = false;

  takeClient(client: Anthropic, fingerprint: string): void {
    this.cached = { client, fingerprint };
  }

  getClient(fingerprint: string): Anthropic | null {
    return this.cached?.fingerprint === fingerprint ? this.cached.client : null;
  }

  invalidate(): void {
    this.cached = null;
  }

  tryAcquireAiSlot(): void {
    if (this.busy) throw new Error("上一次生成还在进行中,请稍候");
    this.busy = true;
  }

  releaseAiSlot(): void {
    this.busy = false;
  }
}

declare module "@cordisjs/core" {
  interface Context {
    ai: AiService;
  }
}

// --- Harness(演示 + 真实任务的运行时状态) ---------------------------------

export class HarnessService extends Service {
  static [Service.provide] = "harness";

  constructor(ctx: Context) {
    super(ctx, "harness", true);
  }

  static [Service.immediate] = true;

  /** 演示工作台的仿真状态(进程内,不落盘)。 */
  readonly demoWorkspaces = new Map<string, WorkspaceHarness>();
  /** 真实工作台的运行时状态(落盘于 <dataRoot>/tasks/)。 */
  readonly liveWorkspaces = new Map<string, LiveWorkspace>();

  /** Claude Code 探活缓存(60s TTL + 并发去重)。 */
  claudeStatusCache: ClaudeCodeStatus = {
    state: "unknown",
    version: null,
    checkedAt: null,
  };
  claudeStatusCheckedAt = 0;
  claudeStatusInFlight: Promise<ClaudeCodeStatus> | null = null;

  protected override async stop(): Promise<void> {
    // 容器停(进程退出)时:中止还在跑的真实任务、清掉仿真计时器。
    for (const workspace of this.liveWorkspaces.values()) {
      for (const controller of workspace.controllers.values()) {
        controller.abort();
      }
      if (workspace.saveTimer) {
        clearTimeout(workspace.saveTimer);
        workspace.saveTimer = null;
      }
    }
  }
}

declare module "@cordisjs/core" {
  interface Context {
    harness: HarnessService;
  }
  interface Events {
    "harness.task.completed": (payload: {
      workspaceId: string;
      title: string;
      workingDirectory: string;
      changedFiles: string[];
    }) => void;
  }
}

// --- Memory ----------------------------------------------------------------

export class MemoryService extends Service {
  static [Service.provide] = "memory";
  static inject = ["paths"];

  constructor(ctx: Context) {
    super(ctx, "memory", true);
  }

  protected override async start(): Promise<void> {
    // 任务完成 → 长期记忆:监听容器事件,执行层与记忆层互不引用。
    this.ctx.on("harness.task.completed", (payload) => {
      const files = payload.changedFiles.filter(Boolean).slice(0, 6);
      this.append(
        {
          kind: "episode",
          text:
            files.length > 0
              ? `任务「${payload.title}」在 ${payload.workingDirectory} 完成,改动:${files.join("、")}`
              : `任务「${payload.title}」在 ${payload.workingDirectory} 完成`,
          tags: ["task", "done"],
        },
        { workspaceId: payload.workspaceId, origin: "task" },
      );
    });
  }

  list(): BuddyMemoryNote[] {
    // 委托给纯函数层(memory.server 是无状态的叶子)。
    return listMemoryNotes(this.ctx.paths.dataRoot);
  }

  append(
    input: unknown,
    options?: { workspaceId?: string; origin?: "chat" | "task" | "agent" },
  ) {
    return appendMemoryNote(this.ctx.paths.dataRoot, input, options);
  }

  remove(id: string): boolean {
    return deleteMemoryNote(this.ctx.paths.dataRoot, id);
  }
}

declare module "@cordisjs/core" {
  interface Context {
    memory: MemoryService;
  }
}

// --- Buddy ----------------------------------------------------------------

export class BuddyService extends Service {
  static [Service.provide] = "buddy";

  constructor(ctx: Context) {
    super(ctx, "buddy", true);
  }

  static [Service.immediate] = true;

  busy = false;
}

declare module "@cordisjs/core" {
  interface Context {
    buddy: BuddyService;
  }
}

// --- 容器 ------------------------------------------------------------------

const holder = globalThis as unknown as {
  __openbuddyAppRuntime?: Context;
};

function createAppRuntime(): Context {
  const ctx = new Context();
  applyCorePlugins(ctx);
  ctx.plugin(AiService);
  ctx.plugin(HarnessService);
  ctx.plugin(MemoryService);
  ctx.plugin(BuddyService);
  return ctx;
}

/**
 * 平台容器(进程级单例,globalThis 防dev HMR 重建):
 * core 插件集 + 应用插件集。start 幂等。
 */
export function getRuntime(): Context {
  holder.__openbuddyAppRuntime ??= createAppRuntime();
  const ctx = holder.__openbuddyAppRuntime;
  void ctx.start();
  return ctx;
}
