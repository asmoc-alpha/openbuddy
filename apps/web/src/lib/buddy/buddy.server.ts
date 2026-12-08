import { getAnthropicClient, isAiConfigured } from "@/lib/ai/client.server";
import { getAiSettings } from "@/lib/ai/config.server";
import {
  composeSetupWorkspace,
  generateSetupWorkspace,
} from "@/lib/setup-generation.server";
import {
  createTask,
  getHarnessSnapshot,
  getTaskRun,
} from "@/lib/harness.server";
import { generateWidgetSpec } from "@/lib/widgets/generate.server";
import {
  installGeneratedWidget,
  listGeneratedWidgets,
} from "@/lib/widgets/generated.server";
import { getWorkspaceLibrary } from "@/lib/instances.server";
import { getWorkspaceService, markWorkspaceHome } from "@/lib/workspace-service.server";
import { dataRoot } from "@/lib/templates.server";
import {
  memoryContextBlock,
  appendMemoryNote,
  listMemoryNotes,
} from "./memory.server";
import {
  ACTIONS_PER_ROUND,
  parseBuddyRound,
  type BuddyAction,
  type BuddyRound,
} from "./round";
import { readFileSync, writeFileSync, mkdirSync, renameSync, existsSync } from "node:fs";
import path from "node:path";

/**
 * OpenBuddy 超级 Agent 的执行循环:一条消息进来,它带着长期记忆与平台
 * 能力工作——配置工作台、生成面板、创建并分派任务——直到给出回答。
 *
 * 模型提议(JSON 行动协议,与 plan/面板生成同一套已验证模式),平台决定:
 * 每个行动映射到一个现有的服务端函数,确定性执行,结果喂回下一轮。
 * 三件事它没有工具、也没有授权去做:改允许目录、删工作台、代替人审批。
 */

const BUDDY_MAX_ROUNDS = 4;
const HISTORY_MAX = 30;
const BUDDY_MAX_TOKENS = 16_000;

// 一次只跑一个对话轮;与 AI 全局单槽相互独立——工具内部的生成各自占那个槽。
let conversationBusy = false;

interface ExecutedAction {
  tool: string;
  ok: boolean;
  summary: string;
}

interface ConversationMessage {
  role: "user" | "assistant";
  text: string;
}

function conversationFile(dataRoot: string): string {
  return path.join(dataRoot, "buddy", "conversation.json");
}

function readHistory(dataRoot: string): ConversationMessage[] {
  const file = conversationFile(dataRoot);
  if (!existsSync(file)) return [];
  try {
    const parsed = JSON.parse(readFileSync(file, "utf8")) as {
      messages?: ConversationMessage[];
    };
    return Array.isArray(parsed.messages) ? parsed.messages.slice(-HISTORY_MAX) : [];
  } catch {
    return [];
  }
}

function appendHistory(
  dataRoot: string,
  entries: ConversationMessage[],
): void {
  const file = conversationFile(dataRoot);
  const messages = [...readHistory(dataRoot), ...entries].slice(-HISTORY_MAX);
  mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.tmp`;
  writeFileSync(temporary, JSON.stringify({ messages }, null, 2), "utf8");
  renameSync(temporary, file);
}

// --- 行动协议的解析 -------------------------------------------------------


// --- 工具执行(全部映射现有服务端函数) -------------------------------------

function listOfWorkbenches(): string {
  const library = getWorkspaceLibrary();
  const home = library.instances.find((instance) => instance.home);
  return library.instances
    .map((instance) => {
      const flags = [
        instance.home ? "首页" : "",
        instance.damaged ? "损坏" : "",
        !instance.listed ? "未列出" : "",
      ]
        .filter(Boolean)
        .join(",");
      return `- ${instance.id}「${instance.title}」rev ${instance.revision ?? "?"}${flags ? ` [${flags}]` : ""}`;
    })
    .join("\n");
}

function platformSummary(): string {
  const library = getWorkspaceLibrary();
  const widgets = listGeneratedWidgets(dataRoot());
  const home = library.instances.find((instance) => instance.home);
  return [
    `本机工作台 ${library.instances.length} 个${home ? `,首页是「${home.title}」(${home.id})` : "(还没有设首页)"}`,
    ...library.instances.map(
      (instance) => `- ${instance.id}「${instance.title}」rev ${instance.revision ?? "?"}${instance.home ? " [首页]" : ""}${instance.damaged ? " [损坏]" : ""}`,
    ),
    `Agent 生成的面板 ${widgets.length} 个${widgets.length > 0 ? `:${widgets.map((widget) => widget.title).join("、")}` : ""}`,
  ].join("\n");
}

function executeAction(action: BuddyAction): ExecutedAction {
  const args = action.args;
  const arg = (key: string): string =>
    typeof args[key] === "string" ? (args[key] as string).trim() : "";
  try {
    switch (action.tool) {
      case "workbench_list": {
        return { tool: action.tool, ok: true, summary: listOfWorkbenches() };
      }
      case "workbench_snapshot": {
        const id = arg("workspaceId");
        const snapshot = getHarnessSnapshot(id);
        return {
          tool: action.tool,
          ok: true,
          summary: `「${id}」模式 ${snapshot.mode},任务 ${snapshot.tasks.length} 个:${snapshot.tasks
            .slice(0, 8)
            .map((task) => `${task.title}(${task.status})`)
            .join("、") || "无"}`,
        };
      }
      case "workbench_compose": {
        const id = arg("workspaceId");
        const service = getWorkspaceService(id);
        if (!service) {
          return { tool: action.tool, ok: false, summary: `工作台 ${id} 不存在` };
        }
        const current = service.snapshot();
        const result = composeSetupWorkspace({
          workspace: current.workspace,
          operation: args.operation,
          workspaceId: id,
        });
        // compose 是纯计算;真正落盘要经过工作台服务,写成一个修订。
        const applied = service.applyCandidate(result.workspace, "OpenBuddy 编辑工作台");
        if (!applied.ok) {
          return { tool: action.tool, ok: false, summary: applied.message };
        }
        const paths = result.changedPaths.length > 0 ? `(${result.changedPaths.join("、")})` : "";
        return {
          tool: action.tool,
          ok: true,
          summary: `已保存为 rev ${applied.value.revision}${paths}: ${result.summary || "布局已更新"}`,
        };
      }
      case "workbench_generate": {
        const description = arg("description");
        if (!description) {
          return { tool: action.tool, ok: false, summary: "需要 description" };
        }
        return { tool: action.tool, ok: true, summary: `GENERATE:${description}` };
      }
      case "workbench_set_home": {
        const id = arg("workspaceId");
        const result = markWorkspaceHome(id, true);
        if (!result.ok) {
          return { tool: action.tool, ok: false, summary: "设首页失败:工作台不存在" };
        }
        return { tool: action.tool, ok: true, summary: `首页已设为「${id}」` };
      }
      case "widget_generate_install": {
        const intent = arg("intent");
        if (!intent) {
          return { tool: action.tool, ok: false, summary: "需要 intent" };
        }
        return { tool: action.tool, ok: true, summary: `WIDGET:${intent}` };
      }
      case "task_create": {
        const id = arg("workspaceId");
        const title = arg("title");
        if (!id || !title) {
          return { tool: action.tool, ok: false, summary: "需要 workspaceId 与 title" };
        }
        const result = createTask(id, {
          title,
          ...(typeof args.details === "string" ? { details: args.details } : {}),
        });
        if (!result.ok) {
          return { tool: action.tool, ok: false, summary: result.error.message };
        }
        return {
          tool: action.tool,
          ok: true,
          summary: `任务已创建并派给 Claude Code:${result.value.title}(id ${result.value.id}),它会先只读调查,方案出来后等人在工作台里批准`,
        };
      }
      case "task_status": {
        const id = arg("workspaceId");
        const taskId = arg("taskId");
        if (taskId) {
          const result = getTaskRun(id, taskId);
          if (!result.ok) {
            return { tool: action.tool, ok: false, summary: result.error.message };
          }
          return {
            tool: action.tool,
            ok: true,
            summary: `任务 ${taskId} 状态 ${result.value.state},最近输出:${result.value.entries
              .slice(-2)
              .map((entry) => (entry.type === "message" ? entry.text : entry.type))
              .join(" / ")
              .slice(0, 160)}`,
          };
        }
        const snapshot = getHarnessSnapshot(id);
        return {
          tool: action.tool,
          ok: true,
          summary: `任务 ${snapshot.tasks.length} 个:${snapshot.tasks
            .slice(0, 10)
            .map((task) => `${task.title}(${task.status})`)
            .join("、") || "无"}`,
        };
      }
      case "memory_search": {
        const query = arg("query");
        const notes = listMemoryNotes(dataRoot()).filter((note) =>
          query ? note.text.includes(query) || (note.tags ?? []).some((tag) => tag.includes(query)) : true,
        );
        return {
          tool: action.tool,
          ok: true,
          summary:
            notes.slice(0, 8).map((note) => `[${note.kind}] ${note.text}`).join("\n") ||
            "没有匹配的记忆",
        };
      }
      default:
        return { tool: action.tool, ok: false, summary: `未知工具 ${action.tool}` };
    }
  } catch (error) {
    return {
      tool: action.tool,
      ok: false,
      summary: error instanceof Error ? error.message : String(error),
    };
  }
}

// --- 系统提示 -------------------------------------------------------------

function systemPrompt(root: string): string {
  return `你是 OpenBuddy,这个平台里的超级 Agent:一个常驻的、有长期记忆的助手,跨所有工作台工作。用户用中文和你交流,你也用中文回答。

你能做的事(每个工具一轮最多 5 个):
- workbench_list / workbench_snapshot {workspaceId} — 看有哪些工作台、某个工作台的任务状态
- workbench_compose {workspaceId, operation} — 编辑已有工作台:operation 是 {type:"add"|"remove"|"replace"|"configure"|"arrange"|"resize", ...},add 形如 {type:"add", plugin:"<插件id>", props:{}}
- workbench_generate {description} — 从一句话生成一个全新的工作台(耗时较长,谨慎使用)
- workbench_set_home {workspaceId} — 把某个工作台设为用户打开平台时的首页
- widget_generate_install {intent} — 一句话生成一个新面板并安装(数据源 tasks/agents/files/runs;呈现 list/stats/table/text)
- task_create {workspaceId, title, details?} — 创建任务并派给本机 Claude Code;它会先只读调查,方案出来后等人在工作台里批准。演示工作台(没设工作目录)不会真的派活,会把这句如实转告用户
- task_status {workspaceId, taskId?} — 查任务状态与最近输出
- memory_write {kind, text, tags?} / memory_search {query?} — 写入与检索长期记忆

边界(没有这些工具,也不要向用户许诺):
- 你不能修改「允许开放的目录」——那涉及 Agent 能碰哪些磁盘目录,永远由用户在设置里自己决定
- 你不能删除工作台
- 你不能代替用户审批任务;方案出来后由用户在工作台里批准或要求修改

当前平台状态:
${platformSummary()}

${memoryContextBlock(root)}

输出协议:每一轮只输出一个 JSON 对象,不要包裹代码块:
{"say": "给用户看的话(中文,简短)", "actions": [{"tool": "...", "args": {...}}], "remember": [{"kind": "fact|decision|episode|preference", "text": "...", "tags": ["..."]}]}
- 有事要做就填 actions;需要长期记住什么就填 remember;say 里告诉用户你做了什么/打算做什么。
- 没有要做的就给空 actions,把回答完整写在 say 里。
- 生成新工作台(widget/workbench 的 generate)耗时较长,先告诉用户你在做。`;
}

// --- 主循环 ---------------------------------------------------------------

export interface BuddyChatAction {
  tool: string;
  ok: boolean;
  summary: string;
}

export interface BuddyChatResult {
  say: string;
  actions: BuddyChatAction[];
  rounds: number;
}

export async function buddyChat(message: string): Promise<BuddyChatResult> {
  if (conversationBusy) {
    throw new Error("上一轮对话还在进行中,稍等一下");
  }
  conversationBusy = true;
  try {
    const root = dataRoot();
    if (!isAiConfigured()) {
      return {
        say: "还没有配置模型。先到 /settings 配好模型和 API Key,再回来找我。",
        actions: [],
        rounds: 0,
      };
    }
    const client = getAnthropicClient();
    const { model } = getAiSettings();
    const history = readHistory(root);

    const executed: BuddyChatAction[] = [];
    const memoryWrites: string[] = [];
    let finalSay = "";
    let roundsUsed = 0;
    // messages 形状:轮与轮之间注入工具结果作为 user 观察消息。
    const conversation: { role: "user" | "assistant"; content: string }[] = [
      ...history.slice(-8).map((entry) => ({
        role: entry.role,
        content: entry.text,
      })),
      { role: "user" as const, content: message },
    ];

    for (let step = 0; step < BUDDY_MAX_ROUNDS; step++) {
      roundsUsed = step + 1;
      const response = await client.messages.create({
        model,
        max_tokens: BUDDY_MAX_TOKENS,
        system: [
          {
            type: "text",
            text: systemPrompt(root),
            cache_control: { type: "ephemeral" },
          },
        ],
        messages: conversation.map((entry) => ({
          role: entry.role,
          content: [{ type: "text" as const, text: entry.content }],
        })),
      });

      const text = response.content
        .filter((block) => block.type === "text")
        .map((block) => block.text)
        .join("");

      const parsed = parseBuddyRound(text);
      if ("error" in parsed) {
        // 输出跑偏了,把问题喂回去重试;轮数上限之内还有机会。
        conversation.push({
          role: "user",
          content: `[系统] 你上一次的输出无法解析(${parsed.error})。只输出一个 JSON 对象,格式:{\"say\": \"...\", \"actions\": [...], \"remember\": [...]}`,
        });
        continue;
      }

      const step0 = parsed.round as BuddyRound;
      finalSay = step0.say;
      if (step0.remember) {
        for (const entry of step0.remember) {
          const written = appendMemoryNote(
            root,
            entry,
            { origin: "agent" },
          );
          if (written.ok) memoryWrites.push(written.note.text);
        }
      }

      if (step0.actions.length === 0) break;

      const observations: string[] = [];
      for (const action of step0.actions) {
        const outcome = executeAction(action);
        // 生成类行动返回哨兵,在这里真正执行(它们自带 AI 槽位与重试)。
        if (outcome.ok && outcome.summary.startsWith("GENERATE:")) {
          try {
            const result = await generateSetupWorkspace({
              description: outcome.summary.slice("GENERATE:".length),
            });
            observations.push(`workbench_generate:已生成新工作台草稿「${result.workspace.title}」,请在配置室里确认后启用`);
            executed.push({
              tool: "workbench_generate",
              ok: true,
              summary: `已生成新工作台草稿「${result.workspace.title}」(在配置室等待确认启用)`,
            });
          } catch (error) {
            const detail = error instanceof Error ? error.message : String(error);
            observations.push(`workbench_generate 失败:${detail}`);
            executed.push({ tool: "workbench_generate", ok: false, summary: detail });
          }
          continue;
        }
        if (outcome.ok && outcome.summary.startsWith("WIDGET:")) {
          const spec = await generateWidgetSpec(outcome.summary.slice("WIDGET:".length));
          if (!spec.ok) {
            observations.push(`widget_generate_install 失败:${spec.error}`);
            executed.push({ tool: "widget_generate_install", ok: false, summary: spec.error });
            continue;
          }
          const installed = installGeneratedWidget(dataRoot(), spec.spec);
          if (!installed.ok) {
            observations.push(`widget_generate_install 失败:${installed.issues.join("; ")}`);
            executed.push({
              tool: "widget_generate_install",
              ok: false,
              summary: installed.issues.join("; "),
            });
            continue;
          }
          observations.push(`widget_generate_install:已安装面板「${installed.spec.title}」(${installed.spec.id}),可以用 workbench_compose 把它加进工作台`);
          executed.push({
            tool: "widget_generate_install",
            ok: true,
            summary: `已安装面板「${installed.spec.title}」(${installed.spec.id})`,
          });
          continue;
        }
        if (action.tool === "memory_write") {
          const written = appendMemoryNote(root, action.args, { origin: "agent" });
          if (written.ok) {
            memoryWrites.push(written.note.text);
            observations.push(`memory_write:已记住「${written.note.text}」`);
          } else {
            observations.push(`memory_write 失败:${written.issues.join("; ")}`);
          }
          continue;
        }
        executed.push({
          tool: action.tool,
          ok: outcome.ok,
          summary: outcome.summary,
        });
        observations.push(`${action.tool}: ${outcome.ok ? "成功" : "失败"} — ${outcome.summary}`);
      }

      conversation.push({ role: "assistant", content: text });
      conversation.push({
        role: "user",
        content: `[系统观察结果]\n${observations.join("\n")}\n\n继续:还有要做的事就输出下一轮 JSON,做完了就在 say 里给用户一个完整的回答。`,
      });
    }

    if (executed.length > 0 && !finalSay) {
      finalSay = executed
        .map((action) => (action.ok ? `✓ ${action.summary}` : `✗ ${action.summary}`))
        .join("; ");
    }
    appendHistory(root, [
      { role: "user", text: message },
      {
        role: "assistant",
        text: [finalSay, ...memoryWrites.map((text) => `(记住:${text})`)]
          .filter(Boolean)
          .join("\n"),
      },
    ]);

    return {
      say: finalSay || "我想想再答。",
      actions: executed,
      rounds: roundsUsed,
    };
  } finally {
    conversationBusy = false;
  }
}
