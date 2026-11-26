import { jsonError, jsonOk } from "@/lib/api-errors";
import { validInstanceId } from "@/lib/request-validation";
import { getWorkspaceService } from "@/lib/workspace-service.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!validInstanceId(id)) {
    return jsonError("not-found", "工作台不存在");
  }

  const service = getWorkspaceService(id);
  if (!service) {
    return jsonError("not-found", "工作台不存在");
  }

  return jsonOk({ snapshot: service.snapshot() });
}
