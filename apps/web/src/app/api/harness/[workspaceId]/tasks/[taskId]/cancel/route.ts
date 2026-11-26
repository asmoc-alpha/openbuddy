import {
  harnessError,
  harnessOk,
  invalidHarnessRequest,
} from "@/lib/harness-api";
import { cancelTask } from "@/lib/harness.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  _request: Request,
  {
    params,
  }: { params: Promise<{ workspaceId: string; taskId: string }> },
) {
  const { workspaceId, taskId } = await params;
  if (
    !/^[a-z][a-z0-9-]*$/.test(workspaceId) ||
    !/^[a-zA-Z0-9-]+$/.test(taskId)
  ) {
    return invalidHarnessRequest("非法 workspaceId 或 taskId");
  }

  const result = cancelTask(workspaceId, taskId);
  if (!result.ok) return harnessError(result.error);
  return harnessOk({ task: result.value });
}
