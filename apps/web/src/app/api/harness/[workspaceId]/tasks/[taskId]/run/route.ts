import {
  harnessError,
  harnessOk,
  invalidHarnessRequest,
} from "@/lib/harness-api";
import { getTaskRun } from "@/lib/harness.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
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

  const sinceSeq = Number.parseInt(
    new URL(request.url).searchParams.get("sinceSeq") ?? "0",
    10,
  );
  const result = getTaskRun(
    workspaceId,
    taskId,
    Number.isFinite(sinceSeq) ? sinceSeq : 0,
  );
  if (!result.ok) return harnessError(result.error);
  return harnessOk({ run: result.value });
}
