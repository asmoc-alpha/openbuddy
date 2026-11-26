import {
  harnessError,
  harnessOk,
  invalidHarnessRequest,
} from "@/lib/harness-api";
import { detectClaudeCode } from "@/lib/agents/claude-code.server";
import { createTask } from "@/lib/harness.server";
import { readJsonObject } from "@/lib/request-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Hands a new task to the workbench's agent. */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ workspaceId: string }> },
) {
  const { workspaceId } = await params;
  if (!/^[a-z][a-z0-9-]*$/.test(workspaceId)) {
    return invalidHarnessRequest("非法 workspaceId");
  }

  const body = await readJsonObject(request);
  if (!body.ok) return invalidHarnessRequest(body.message);
  // Know whether the agent can be used before deciding, not from a moment ago.
  await detectClaudeCode();
  const result = createTask(workspaceId, {
    title: body.value.title,
    details: body.value.details,
  });
  if (!result.ok) return harnessError(result.error);
  return harnessOk({ task: result.value });
}
