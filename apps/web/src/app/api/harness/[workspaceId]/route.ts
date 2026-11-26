import {
  harnessOk,
  invalidHarnessRequest,
} from "@/lib/harness-api";
import { getHarnessSnapshot } from "@/lib/harness.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ workspaceId: string }> },
) {
  const { workspaceId } = await params;
  if (!/^[a-z][a-z0-9-]*$/.test(workspaceId)) {
    return invalidHarnessRequest("非法 workspaceId");
  }
  return harnessOk({ snapshot: getHarnessSnapshot(workspaceId) });
}
