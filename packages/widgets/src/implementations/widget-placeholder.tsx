"use client";

import { CircleAlert, Construction, KeyRound, Puzzle } from "lucide-react";

import { Badge } from "@openbuddy/ui/components/badge";
import type { ResolvedPanel } from "@openbuddy/core/client";

const statusView = {
  unimplemented: { label: "即将推出", icon: Construction, tone: "neutral" },
  "unknown-widget": { label: "未知插件", icon: Puzzle, tone: "danger" },
  "invalid-props": { label: "配置有误", icon: CircleAlert, tone: "danger" },
  "missing-grant": { label: "缺少授权", icon: KeyRound, tone: "warning" },
  ready: { label: "就绪", icon: Puzzle, tone: "neutral" },
} as const;

/**
 * A panel that cannot render yet is a held place, not an error: the name of
 * what will go here, when, and — for the few who want it — what it was given.
 */
export function WidgetPlaceholder({ panel }: { panel: ResolvedPanel }) {
  const view = statusView[panel.status];
  const Icon = view.icon;
  const held = panel.status === "unimplemented";

  return (
    <div className="flex h-full flex-col items-center justify-center gap-1.5 p-6 text-center">
      <span
        className="mb-1 flex size-9 items-center justify-center rounded-xl border border-border bg-muted"
        aria-hidden
      >
        <Icon className="size-4 text-muted-foreground" strokeWidth={1.6} />
      </span>
      <div className="flex items-center gap-2">
        <span className="text-sm font-semibold text-foreground">
          {panel.displayName ?? panel.title}
        </span>
        <Badge tone={view.tone} size="sm">
          {view.label}
        </Badge>
      </div>
      {panel.displayName ? (
        <span className="font-mono text-xs text-muted-foreground">
          {panel.widget}
        </span>
      ) : null}
      {held ? (
        <p className="max-w-xs text-[13px] leading-relaxed text-muted-foreground">
          这个位置留给它。渲染器就绪后,面板会按这里的配置直接出现。
        </p>
      ) : (
        <p className="max-w-xs text-[13px] leading-relaxed text-muted-foreground">
          这个面板暂时无法渲染。
        </p>
      )}
      {panel.diagnostics.length > 0 ? (
        <ul className="mt-1 max-w-full space-y-1 text-left text-xs text-muted-foreground">
          {panel.diagnostics.map((issue, index) => (
            <li key={`${issue.code}-${index}`} className="truncate">
              <span className="font-mono text-destructive">{issue.code}</span>{" "}
              {issue.message}
            </li>
          ))}
        </ul>
      ) : null}
      {Object.keys(panel.props).length > 0 ? (
        <details className="mt-2 max-w-full text-left">
          <summary className="cursor-pointer text-xs text-muted-foreground transition-colors hover:text-foreground">
            查看配置
          </summary>
          <pre className="mt-1.5 max-w-full overflow-auto rounded-md bg-muted px-2.5 py-2 text-left font-mono text-xs leading-relaxed text-secondary-foreground">
            {JSON.stringify(panel.props, null, 2)}
          </pre>
        </details>
      ) : null}
    </div>
  );
}
