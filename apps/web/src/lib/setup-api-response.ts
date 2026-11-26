import { NextResponse } from "next/server";

import { mapAiError } from "./ai/errors.server";
import { SetupRequestError } from "./setup-generation.server";

const NO_STORE = { "Cache-Control": "no-store" } as const;

export function setupErrorResponse(error: unknown): NextResponse {
  if (error instanceof SetupRequestError) {
    return NextResponse.json(
      {
        error: {
          code: error.code,
          message: error.message,
          ...(error.issues.length > 0 ? { issues: error.issues } : {}),
        },
      },
      { status: error.status, headers: NO_STORE },
    );
  }
  const aiError = mapAiError(error);
  return NextResponse.json(
    {
      error: {
        code: aiError.code,
        message: aiError.message,
        ...(aiError.hint ? { hint: aiError.hint } : {}),
      },
    },
    { status: aiError.status, headers: NO_STORE },
  );
}
