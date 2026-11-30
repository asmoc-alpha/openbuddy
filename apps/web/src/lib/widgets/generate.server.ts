import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";

import {
  parseGeneratedWidget,
  type GeneratedWidgetSpec,
} from "@openbuddy/core";
import { widgetManifests as builtInManifests } from "@openbuddy/widgets/manifests";

import {
  AI_MAX_TOKENS,
  getAnthropicClient,
} from "@/lib/ai/client.server";
import { getAiSettings } from "@/lib/ai/config.server";
import { tryAcquireAiSlot, releaseAiSlot } from "@/lib/ai/guard.server";

/**
 * Turns a sentence into a widget spec. The model answers in one constrained
 * shape (structured output), and the platform re-validates it anyway: the
 * model proposes, `parseGeneratedWidget` decides.
 */

const generatedWidgetSchema = z.object({
  id: z
    .string()
    .regex(/^gen-[a-z0-9-]+$/, "以 gen- 开头,后接小写字母、数字或连字符")
    .max(44),
  title: z.string().min(1).max(30),
  description: z.string().max(200).optional(),
  source: z.discriminatedUnion("kind", [
    z.object({
      kind: z.literal("tasks"),
      status: z
        .array(
          z.enum([
            "queued",
            "assigned",
            "running",
            "waiting-approval",
            "done",
            "failed",
            "cancelled",
          ]),
        )
        .optional(),
      taskType: z.string().max(40).optional(),
      limit: z.number().int().min(1).max(50).optional(),
    }),
    z.object({ kind: z.literal("agents") }),
    z.object({
      kind: z.literal("files"),
      root: z.string().max(80).optional(),
      limit: z.number().int().min(1).max(100).optional(),
    }),
    z.object({
      kind: z.literal("runs"),
      entry: z.enum(["diff", "terminal"]).optional(),
      limit: z.number().int().min(1).max(100).optional(),
    }),
  ]),
  view: z.discriminatedUnion("type", [
    z.object({ type: z.literal("list") }),
    z.object({
      type: z.literal("stats"),
      groupBy: z.enum(["status", "taskType"]).optional(),
    }),
    z.object({ type: z.literal("table") }),
    z.object({
      type: z.literal("text"),
      template: z.string().min(1).max(600),
    }),
  ]),
});

const SYSTEM = `你在 OpenBuddy 工作台平台里,把用户的一句需求变成一个"面板组件"的规格(JSON)。

面板不是代码,是数据:平台用一个固定的渲染器解释它。你只能在这些原语里表达:

source(数据从哪来):
- { kind: "tasks", status?: [...], taskType?: "...", limit?: 1~50 }  任务列表,可按状态、类型过滤
  status 只能取这些值:queued, assigned, running, waiting-approval, done, failed, cancelled
- { kind: "agents" }  工作台里的 Agent 名单
- { kind: "files", root?: "...", limit?: 1~100 }  文件库,可限定在某个目录下
- { kind: "runs", entry?: "diff" | "terminal", limit?: 1~100 }  当前任务运行产生的差异或终端输出

view(怎么呈现):
- { type: "list" }  行列表(标题 + 状态 + 元信息)
- { type: "stats", groupBy?: "status" | "taskType" }  计数块,只支持 tasks
- { type: "table" }  表格(带表头,适合文件、差异这类多字段数据)
- { type: "text", template: "..." }  一段文字模板,支持占位符:
  {{count}}=条数, {{latest}}=最新一条的标题, {{byStatus}}=分组计数(如"待审批 2 · 运行中 1")
  模板最长 600 字符,例如 "## 发布检查单\n共 {{count}} 项待处理,最新:{{latest}}"

规则:
- id 必须以 gen- 开头,后接小写字母、数字或连字符;title 是面板名,中文,不超过 30 字;
- description 一句话说明它给谁看什么;
- 数据里没有的东西(文件内容、日历、聊天记录…)不要声称能做;
- 只输出 JSON,不要解释。`;

export type GenerateResult =
  | { ok: true; spec: GeneratedWidgetSpec }
  | { ok: false; error: string; issues?: string[] };

export async function generateWidgetSpec(
  intent: string,
): Promise<GenerateResult> {
  const client = getAnthropicClient();
  const { model } = getAiSettings();
  tryAcquireAiSlot();
  try {
    let attempt = intent;
    let issues: string[] | undefined;
    // The model proposes, the platform decides: a spec that fails validation
    // goes back with the issues, up to three tries.
    for (let tries = 0; tries < 3; tries++) {
      const message = await client.messages.create({
        model,
        max_tokens: AI_MAX_TOKENS,
        system: [
          {
            type: "text",
            text: SYSTEM,
            cache_control: { type: "ephemeral" },
          },
        ],
        messages: [{ role: "user", content: attempt }],
        output_config: {
          effort: "low",
          format: zodOutputFormat(generatedWidgetSchema),
        },
      });

      if (message.stop_reason === "refusal") {
        return { ok: false, error: "模型拒绝了这次生成请求" };
      }

      const text = message.content
        .filter((block) => block.type === "text")
        .map((block) => block.text)
        .join("");
      let parsedJson: unknown = text;
      try {
        parsedJson = JSON.parse(text);
      } catch {
        issues = ["输出不是合法 JSON"];
        attempt = `${intent}\n\n注意:只输出 JSON 本体,不要包裹代码块或解释。`;
        continue;
      }

      const parsed = parseGeneratedWidget(parsedJson);
      if (!parsed.ok) {
        issues = parsed.issues;
        attempt = `${intent}\n\n你上一次的输出未通过校验:${parsed.issues.join("; ")}。请重新输出完整的 JSON 规格。`;
        continue;
      }

      // The id is the install address; collisions with the built-in
      // vocabulary would shadow a real widget, so try a suffixed id once.
      if (
        builtInManifests.some((manifest) => manifest.name === parsed.spec.id)
      ) {
        const rename = parseGeneratedWidget({
          ...(typeof parsedJson === "object" && parsedJson !== null
            ? parsedJson
            : {}),
          id: `${parsed.spec.id}-gen`,
        });
        if (
          rename.ok &&
          !builtInManifests.some(
            (manifest) => manifest.name === rename.spec.id,
          )
        ) {
          return { ok: true, spec: rename.spec };
        }
        issues = [`id ${parsed.spec.id} 与内置插件重名`];
        attempt = `${intent}\n\n你上一次的输出未通过校验:${issues.join("; ")}。换一个 gen- 开头的 id,重新输出完整的 JSON 规格。`;
        continue;
      }
      return { ok: true, spec: parsed.spec };
    }
    return {
      ok: false,
      error: "生成的规格多次未通过校验",
      ...(issues ? { issues } : {}),
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  } finally {
    releaseAiSlot();
  }
}
