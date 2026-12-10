import { spawn, execFile } from "node:child_process";
import { createInterface } from "node:readline";

/**
 * The local Claude Code CLI, run the way OpenBuddy needs it: without an
 * interactive terminal, with only the tools a phase allows, and with every
 * step streamed back as it happens.
 *
 * Two phases, and the difference between them is the whole safety story:
 *
 *   read-only  the agent may read and search. That is all it has — the tool
 *              list is an allow-list, so there is no way round it. (Claude
 *              Code's own "plan" permission mode is not enough on its own: an
 *              agent in it can still reach for the shell and write a file.)
 *   execute    after a person has approved the plan, the session continues
 *              with editing tools and the shell.
 */

const COMMAND = "claude";
import { getRuntime } from "../runtime.server";

export type Phase = "read-only" | "execute";

const TOOLS: Record<Phase, string> = {
  "read-only": "Read,Glob,Grep",
  execute: "Read,Glob,Grep,Edit,Write,Bash",
};

export const PHASE_TIMEOUT_MS: Record<Phase, number> = {
  "read-only": 10 * 60_000,
  execute: 30 * 60_000,
};

/** How much of any one thing is kept for the transcript. */
const CLIP = { read: 400, terminal: 4000, message: 8000 } as const;

function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}\n…(已截断,共 ${text.length} 字符)` : text;
}

export const CLAUDE_CODE_NOT_INSTALLED =
  "没有找到 claude 命令。请先安装 Claude Code,或确认它在 PATH 里。";

// ---------------------------------------------------------------------------
// Is it there, and is it signed in?
// ---------------------------------------------------------------------------

export interface ClaudeCodeStatus {
  state: "ok" | "not-logged-in" | "not-installed" | "unknown";
  version: string | null;
  checkedAt: string | null;
}

const UNKNOWN: ClaudeCodeStatus = { state: "unknown", version: null, checkedAt: null };
const STATUS_TTL_MS = 60_000;

// 探活缓存的状态由容器持有(runtime.server 的 HarnessService)。
const status = () => getRuntime().harness;

function run(command: string, args: string[], timeout: number): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(command, args, { timeout, env: process.env }, (error, stdout) => {
      if (error) reject(error);
      else resolve(stdout);
    });
  });
}

export async function detectClaudeCode(
  options: { force?: boolean } = {},
): Promise<ClaudeCodeStatus> {
  const harness = status();
  if (harness.claudeStatusInFlight) return harness.claudeStatusInFlight;
  // force(设置页的「重新检测」按钮)绕过 60 秒缓存,立刻跑一次;
  // in-flight 去重仍然生效。
  if (
    !options.force &&
    Date.now() - harness.claudeStatusCheckedAt < STATUS_TTL_MS &&
    harness.claudeStatusCache.state !== "unknown"
  ) {
    return harness.claudeStatusCache;
  }

  harness.claudeStatusInFlight = (async () => {
    try {
      const version = (await run(COMMAND, ["--version"], 15_000)).trim();
      let loggedIn = false;
      try {
        const raw = JSON.parse(await run(COMMAND, ["auth", "status"], 20_000));
        loggedIn = raw?.loggedIn === true;
      } catch {
        // Signed out, or a version that answers differently: either way, not usable yet.
      }
      harness.claudeStatusCache = {
        state: loggedIn ? "ok" : "not-logged-in",
        version: version || null,
        checkedAt: new Date().toISOString(),
      };
    } catch {
      harness.claudeStatusCache = {
        state: "not-installed",
        version: null,
        checkedAt: new Date().toISOString(),
      };
    }
    harness.claudeStatusCheckedAt = Date.now();
    return harness.claudeStatusCache;
  })();

  try {
    return await harness.claudeStatusInFlight;
  } finally {
    harness.claudeStatusInFlight = null;
  }
}

/**
 * What is known right now, without waiting — and a refresh if that is stale.
 * A workbench polls its agent list; it should not wait on a process to answer.
 */
export function claudeCodeStatus(): ClaudeCodeStatus {
  const harness = status();
  if (
    Date.now() - harness.claudeStatusCheckedAt > STATUS_TTL_MS &&
    !harness.claudeStatusInFlight
  ) {
    void detectClaudeCode().catch(() => undefined);
  }
  return harness.claudeStatusCache;
}

export function describeClaudeCode(status: ClaudeCodeStatus): string {
  switch (status.state) {
    case "ok":
      return status.version ? `已登录 · ${status.version}` : "已登录";
    case "not-logged-in":
      return "已安装,但没有登录。在终端里运行 claude 登录后再回来。";
    case "not-installed":
      return CLAUDE_CODE_NOT_INSTALLED;
    case "unknown":
      return "还在检测。";
  }
}

// ---------------------------------------------------------------------------
// Running a phase
// ---------------------------------------------------------------------------

export interface RunRequest {
  phase: Phase;
  workingDirectory: string;
  prompt: string;
  /** Continue the session an earlier phase started. */
  resume?: string;
  /** Absolute directory paths the agent may not read, however it goes about it. */
  deniedReads: string[];
}

export type ConnectorEvent =
  | { type: "session"; sessionId: string; model: string | null }
  | { type: "message"; text: string }
  | {
      type: "tool-call";
      callId: string;
      name: string;
      input: Record<string, unknown>;
    }
  | {
      type: "tool-result";
      callId: string;
      name: string;
      ok: boolean;
      output?: string;
    }
  | { type: "terminal"; stream: "stdout" | "stderr"; text: string };

export interface RunOutcome {
  ok: boolean;
  cancelled: boolean;
  sessionId: string | null;
  /** The agent's closing words. */
  text: string;
  costUsd: number | null;
  error?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function textOf(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (isRecord(part) && typeof part.text === "string" ? part.text : ""))
      .join("\n");
  }
  return "";
}

function argsFor(request: RunRequest): string[] {
  // Permission rules name an absolute path with a leading double slash.
  const settings = {
    disableAllHooks: true,
    permissions: { deny: request.deniedReads.map((dir) => `Read(${dir})`) },
  };
  return [
    "-p",
    request.prompt,
    ...(request.resume ? ["--resume", request.resume] : []),
    "--output-format",
    "stream-json",
    "--verbose",
    "--permission-mode",
    request.phase === "read-only" ? "plan" : "acceptEdits",
    "--tools",
    TOOLS[request.phase],
    ...(request.phase === "execute"
      ? ["--allowedTools", "Edit", "Write", "Bash"]
      : []),
    "--strict-mcp-config",
    "--settings",
    JSON.stringify(settings),
  ];
}

/** Ends the agent and anything it started: the shell it spawns is a child of it. */
function stopTree(child: ReturnType<typeof spawn>): void {
  const pid = child.pid;
  if (pid === undefined) return;
  // Negative: the whole process group, which the shell it spawned belongs to.
  try {
    process.kill(-pid, "SIGTERM");
  } catch {
    child.kill("SIGTERM");
  }
  setTimeout(() => {
    try {
      process.kill(-pid, "SIGKILL");
    } catch {
      // Already gone.
    }
  }, 5000).unref();
}

export function runClaudeCode(
  request: RunRequest,
  onEvent: (event: ConnectorEvent) => void,
  signal: AbortSignal,
): Promise<RunOutcome> {
  return new Promise((resolve) => {
    let settled = false;
    let cancelled = false;
    let timedOut = false;
    let sessionId: string | null = null;
    let text = "";
    let costUsd: number | null = null;
    let stderr = "";
    const toolNames = new Map<string, string>();

    const finish = (outcome: RunOutcome): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
      resolve(outcome);
    };

    const child = spawn(COMMAND, argsFor(request), {
      cwd: request.workingDirectory,
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
      detached: true,
    });

    const onAbort = (): void => {
      cancelled = true;
      stopTree(child);
    };
    signal.addEventListener("abort", onAbort, { once: true });
    if (signal.aborted) onAbort();

    const timer = setTimeout(() => {
      timedOut = true;
      stopTree(child);
    }, PHASE_TIMEOUT_MS[request.phase]);

    child.on("error", (error: NodeJS.ErrnoException) => {
      finish({
        ok: false,
        cancelled: false,
        sessionId,
        text,
        costUsd,
        error:
          error.code === "ENOENT"
            ? CLAUDE_CODE_NOT_INSTALLED
            : `没能启动 Claude Code:${error.message}`,
      });
    });

    child.stderr?.on("data", (chunk: Buffer) => {
      stderr = (stderr + chunk.toString("utf8")).slice(-2000);
    });

    const lines = createInterface({ input: child.stdout });
    lines.on("line", (line) => {
      let event: unknown;
      try {
        event = JSON.parse(line);
      } catch {
        return;
      }
      if (!isRecord(event)) return;

      if (event.type === "system" && event.subtype === "init") {
        if (typeof event.session_id === "string") {
          sessionId = event.session_id;
        }
        onEvent({
          type: "session",
          sessionId: sessionId ?? "",
          model: typeof event.model === "string" ? event.model : null,
        });
        return;
      }

      if (event.type === "assistant" && isRecord(event.message)) {
        const content = Array.isArray(event.message.content) ? event.message.content : [];
        for (const block of content) {
          if (!isRecord(block)) continue;
          if (block.type === "text" && typeof block.text === "string") {
            text = block.text;
            onEvent({ type: "message", text: clip(block.text, CLIP.message) });
          } else if (
            block.type === "tool_use" &&
            typeof block.id === "string" &&
            typeof block.name === "string"
          ) {
            toolNames.set(block.id, block.name);
            onEvent({
              type: "tool-call",
              callId: block.id,
              name: block.name,
              input: isRecord(block.input) ? block.input : {},
            });
          }
        }
        return;
      }

      if (event.type === "user" && isRecord(event.message)) {
        const content = Array.isArray(event.message.content) ? event.message.content : [];
        for (const block of content) {
          if (!isRecord(block) || block.type !== "tool_result") continue;
          const callId = typeof block.tool_use_id === "string" ? block.tool_use_id : "";
          const name = toolNames.get(callId) ?? "tool";
          const ok = block.is_error !== true;
          const output = textOf(block.content);
          if (name === "Bash") {
            onEvent({
              type: "terminal",
              stream: ok ? "stdout" : "stderr",
              text: clip(output, CLIP.terminal),
            });
          } else {
            onEvent({
              type: "tool-result",
              callId,
              name,
              ok,
              output: clip(output, CLIP.read),
            });
          }
        }
        return;
      }

      if (event.type === "result") {
        if (typeof event.total_cost_usd === "number") costUsd = event.total_cost_usd;
        if (typeof event.result === "string" && event.result) text = event.result;
      }
    });

    child.on("close", (code) => {
      if (cancelled) {
        finish({ ok: false, cancelled: true, sessionId, text, costUsd });
        return;
      }
      const failed = timedOut || code !== 0;
      finish({
        ok: !failed,
        cancelled: false,
        sessionId,
        text,
        costUsd,
        ...(failed
          ? {
              error: timedOut
                ? "运行超过时限,已停止。可以把任务拆小一些再试。"
                : `Claude Code 没有正常结束(退出码 ${code})。${
                    stderr.trim() ? stderr.trim().slice(-400) : ""
                  }`,
            }
          : {}),
      });
    });
  });
}
