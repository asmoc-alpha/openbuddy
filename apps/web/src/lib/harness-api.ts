import { NextResponse } from "next/server";

import type { HarnessError } from "./harness.server";

const NO_STORE = { "Cache-Control": "no-store" } as const;

export function harnessOk<T extends Record<string, unknown>>(payload: T) {
  return NextResponse.json(payload, { headers: NO_STORE });
}

export function harnessError(error: HarnessError) {
  return NextResponse.json(
    { error: { code: error.code, message: error.message } },
    { status: error.status, headers: NO_STORE },
  );
}

export function invalidHarnessRequest(message: string) {
  return NextResponse.json(
    { error: { code: "invalid", message } },
    { status: 400, headers: NO_STORE },
  );
}
