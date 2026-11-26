import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";

import {
  workspacePlanSchema,
  type PlanModel,
  type PlanModelInput,
  type PlanModelResult,
} from "@openbuddy/core/setup";

import {
  AI_MAX_TOKENS,
  getAnthropicClient,
} from "./client.server";
import { getAiSettings } from "./config.server";
import { AiError } from "./errors.server";

export class ClaudePlanModel implements PlanModel {
  async generate(input: PlanModelInput): Promise<PlanModelResult> {
    const client = getAnthropicClient();
    const { model } = getAiSettings();
    // Use create() rather than parse() so a malformed plan can flow into the
    // repair loop instead of throwing before we can show the model its errors.
    const message = await client.messages.create({
      model,
      max_tokens: AI_MAX_TOKENS,
      thinking: { type: "adaptive" },
      system: [
        {
          type: "text",
          text: input.system,
          cache_control: { type: "ephemeral" },
        },
      ],
      messages: [{ role: "user", content: input.user }],
      output_config: {
        effort: "high",
        format: zodOutputFormat(workspacePlanSchema),
      },
    });

    if (message.stop_reason === "refusal") {
      throw new AiError(
        "ai-refused",
        "模型拒绝了这次工作台配置请求",
        422,
      );
    }

    const text = message.content
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("");

    let plan: unknown = text;
    try {
      plan = JSON.parse(text);
    } catch {
      // Keep the raw text; the generation pipeline will feed it back for repair.
    }

    return {
      plan,
      usage: {
        inputTokens: message.usage.input_tokens,
        outputTokens: message.usage.output_tokens,
      },
    };
  }
}
