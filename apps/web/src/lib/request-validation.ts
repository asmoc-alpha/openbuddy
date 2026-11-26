import type { ManualSettings } from "@openbuddy/core";

import { isJsonContentType } from "./request-guard";

export type ParseResult<T> =
  | { ok: true; value: T }
  | { ok: false; message: string };

function fail<T>(message: string): ParseResult<T> {
  return { ok: false, message };
}

/**
 * Every route reads its body through here, so every route asks for the JSON
 * content type before parsing.
 */
export async function readJsonBody(
  request: Request,
): Promise<ParseResult<unknown>> {
  if (!isJsonContentType(request.headers.get("content-type"))) {
    return fail("请求体的类型必须是 application/json");
  }
  try {
    return { ok: true, value: await request.json() };
  } catch {
    return fail("请求体必须是合法的 JSON");
  }
}

export async function readJsonObject(
  request: Request,
): Promise<ParseResult<Record<string, unknown>>> {
  const body = await readJsonBody(request);
  if (!body.ok) return body;
  if (
    typeof body.value !== "object" ||
    body.value === null ||
    Array.isArray(body.value)
  ) {
    return fail("请求体必须是 JSON 对象");
  }
  return { ok: true, value: body.value as Record<string, unknown> };
}

export type ProposeBody =
  | { source: "ai"; intent: string }
  | { source: "manual"; settings: ManualSettings };

export function parseProposeBody(
  body: Record<string, unknown>,
): ParseResult<ProposeBody> {
  if (body.source === "ai") {
    if (typeof body.intent !== "string" || body.intent.trim().length === 0) {
      return fail("intent 必须是非空字符串");
    }
    if (body.intent.length > 500) {
      return fail("intent 最长 500 个字符");
    }
    return { ok: true, value: { source: "ai", intent: body.intent } };
  }

  if (body.source === "manual") {
    if (typeof body.settings !== "object" || body.settings === null) {
      return fail("settings 必须是对象");
    }
    const raw = body.settings as Record<string, unknown>;
    const settings: ManualSettings = {};

    if ("accentColor" in raw) {
      if (typeof raw.accentColor !== "string") {
        return fail("accentColor 必须是字符串");
      }
      settings.accentColor = raw.accentColor;
    }
    if ("density" in raw) {
      if (raw.density !== "compact" && raw.density !== "comfortable") {
        return fail("density 只能是 compact 或 comfortable");
      }
      settings.density = raw.density;
    }
    if ("locale" in raw) {
      if (typeof raw.locale !== "string") {
        return fail("locale 必须是字符串");
      }
      settings.locale = raw.locale;
    }
    if (Object.keys(settings).length === 0) {
      return fail("settings 至少包含一项");
    }
    return { ok: true, value: { source: "manual", settings } };
  }

  return fail('source 必须是 "ai" 或 "manual"');
}

export function parseProposalId(
  body: Record<string, unknown>,
): ParseResult<string> {
  if (typeof body.proposalId !== "string" || body.proposalId.length === 0) {
    return fail("proposalId 必须是非空字符串");
  }
  return { ok: true, value: body.proposalId };
}

export function parseRevision(
  body: Record<string, unknown>,
): ParseResult<number> {
  if (
    typeof body.revision !== "number" ||
    !Number.isInteger(body.revision) ||
    body.revision < 1
  ) {
    return fail("revision 必须是正整数");
  }
  return { ok: true, value: body.revision };
}

export function validInstanceId(id: string): boolean {
  return /^[a-z0-9-]+$/.test(id);
}
