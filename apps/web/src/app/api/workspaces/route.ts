import { jsonOk } from "@/lib/api-errors";
import { getWorkspaceLibrary } from "@/lib/instances.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The workbenches on this machine, the templates, and the examples. */
export async function GET() {
  return jsonOk(getWorkspaceLibrary());
}
