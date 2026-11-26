"use client";

import { Badge, type BadgeTone } from "@openbuddy/ui/components/badge";

export interface PatchOperationView {
  op: string;
  path: string;
  value?: unknown;
  from?: string;
}

const opTone: Record<string, BadgeTone> = {
  add: "success",
  remove: "danger",
  replace: "warning",
  move: "violet",
  copy: "info",
};

/** What changed, operation by operation: the verb is coloured, the path is not. */
export function PatchDiff({
  patch,
}: {
  patch: readonly PatchOperationView[];
}) {
  return (
    <ul className="space-y-1.5">
      {patch.map((operation, index) => (
        <li
          key={`${operation.op}-${operation.path}-${index}`}
          className="rounded-lg border border-border bg-card px-3 py-2 text-xs shadow-xs"
        >
          <div className="flex items-center gap-2">
            <Badge
              tone={opTone[operation.op] ?? "neutral"}
              appearance="tinted"
              size="sm"
              className="shrink-0 font-mono"
            >
              {operation.op}
            </Badge>
            <span className="min-w-0 break-all font-mono text-secondary-foreground">
              {operation.path}
            </span>
            {operation.from ? (
              <span className="shrink-0 text-muted-foreground">
                原 {operation.from}
              </span>
            ) : null}
          </div>
          {operation.value !== undefined ? (
            <pre className="mt-1.5 max-h-24 overflow-auto whitespace-pre-wrap break-all rounded bg-muted px-2.5 py-1.5 font-mono leading-relaxed text-muted-foreground">
              {JSON.stringify(operation.value, null, 2)}
            </pre>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
