import { NextResponse } from "next/server";

import {
  clearWorkingDirectory,
  getAgentSettings,
  setWorkingDirectory,
} from "@/lib/agents/settings.server";
import { jsonError, jsonOk } from "@/lib/api-errors";
import { readJsonObject, validInstanceId } from "@/lib/request-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

function readId(raw: unknown): string | null {
  return typeof raw === "string" && validInstanceId(raw) ? raw : null;
}

/** Where this workbench's tasks run, as far as the settings are concerned. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const id = readId((await params).id);
  if (!id) return jsonError("not-found", "工作台不存在");
  return NextResponse.json(
    {
      workingDirectory: getAgentSettings().workspaces[id] ?? null,
      allowedDirectories: getAgentSettings().allowedDirectories,
    },
    { headers: NO_STORE },
  );
}

/** Points the workbench at a directory. From then on its tasks go to a real agent. */
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const id = readId((await params).id);
  if (!id) return jsonError("not-found", "工作台不存在");

  const body = await readJsonObject(request);
  if (!body.ok) return jsonError("invalid-request", body.message);
  if (typeof body.value.path !== "string") {
    return jsonError("invalid-request", "path 必须是字符串");
  }

  const result = setWorkingDirectory(id, body.value.path);
  if (!result.ok) return jsonError("invalid-request", result.message);
  return jsonOk({ workingDirectory: result.value.workspaces[id] ?? null });
}

/** Takes the workbench back to the sample: no directory, no real agent. */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const id = readId((await params).id);
  if (!id) return jsonError("not-found", "工作台不存在");
  clearWorkingDirectory(id);
  return jsonOk({ workingDirectory: null });
}
