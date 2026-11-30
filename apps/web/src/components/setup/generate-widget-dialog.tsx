"use client";

import { useState } from "react";
import { Loader2, Sparkles } from "lucide-react";

import type { GeneratedWidgetSpec } from "@openbuddy/core/client";
import { Button } from "@openbuddy/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@openbuddy/ui/components/dialog";
import { Textarea } from "@openbuddy/ui/components/textarea";

/** What a source means, in the reader's words. */
function describeSource(spec: GeneratedWidgetSpec): string {
  if (spec.source.kind === "agents") return "工作台里的 Agent 名单";
  if (spec.source.kind === "files") {
    return `文件库${spec.source.root ? `(目录 ${spec.source.root})` : ""}${spec.source.limit ? ` · 最多 ${spec.source.limit} 个` : ""}`;
  }
  if (spec.source.kind === "runs") {
    return `当前任务的${spec.source.entry === "diff" ? "文件差异" : spec.source.entry === "terminal" ? "终端输出" : "差异与终端输出"}`;
  }
  const parts: string[] = [];
  if (spec.source.status?.length) parts.push(`状态:${spec.source.status.join("、")}`);
  if (spec.source.taskType) parts.push(`类型:${spec.source.taskType}`);
  if (spec.source.limit) parts.push(`最多 ${spec.source.limit} 条`);
  return `任务${parts.length > 0 ? `(${parts.join(" · ")})` : ""}`;
}

function describeView(spec: GeneratedWidgetSpec): string {
  if (spec.view.type === "list") return "行列表";
  if (spec.view.type === "table") return "表格";
  if (spec.view.type === "text") return "文字模板(支持 {{count}} / {{latest}} / {{byStatus}})";
  return `计数块${spec.view.groupBy ? `(按${spec.view.groupBy === "status" ? "状态" : "任务类型"})` : "(按状态)"}`;
}

/** One sentence in, a spec to review, then it joins the vocabulary. */
export function GenerateWidgetDialog({
  open,
  aiConfigured,
  busy,
  onOpenChange,
  onInstalled,
}: {
  open: boolean;
  aiConfigured: boolean;
  busy: boolean;
  onOpenChange: (open: boolean) => void;
  /** Runs after a successful install; the caller adds the panel. */
  onInstalled: (specId: string) => Promise<void>;
}) {
  const [intent, setIntent] = useState("");
  const [spec, setSpec] = useState<GeneratedWidgetSpec | null>(null);
  const [generating, setGenerating] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setIntent("");
    setSpec(null);
    setGenerating(false);
    setInstalling(false);
    setError(null);
  };

  const generate = async () => {
    setGenerating(true);
    setError(null);
    setSpec(null);
    try {
      const response = await fetch("/api/widgets/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ intent: intent.trim() }),
      });
      const body = (await response.json()) as {
        spec?: GeneratedWidgetSpec;
        error?: { message?: string };
      };
      if (!response.ok || !body.spec) {
        setError(body.error?.message ?? "生成失败,再试一次");
        return;
      }
      setSpec(body.spec);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setGenerating(false);
    }
  };

  const install = async () => {
    if (!spec) return;
    setInstalling(true);
    setError(null);
    try {
      const response = await fetch("/api/widgets", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ spec }),
      });
      const body = (await response.json()) as {
        error?: { message?: string };
      };
      if (!response.ok) {
        setError(body.error?.message ?? "安装失败");
        return;
      }
      onOpenChange(false);
      reset();
      await onInstalled(spec.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setInstalling(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>让 AI 生成一个面板</DialogTitle>
          <DialogDescription>
            生成的是一份组件规格(数据),不是代码;安装后立即出现在插件目录里,随时可以删除。
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <Textarea
            value={intent}
            rows={3}
            maxLength={500}
            aria-label="描述想要的面板"
            placeholder="例如:做一个「发布检查单」,把所有待审批的任务列出来。"
            onChange={(event) => setIntent(event.target.value)}
            disabled={generating || installing}
          />

          {error ? (
            <p className="rounded-md bg-destructive/8 px-3 py-2 text-[13px] text-destructive">
              {error}
            </p>
          ) : null}

          {spec ? (
            <div className="space-y-2 rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-[13px]">
              <div className="font-medium text-foreground">
                {spec.title}{" "}
                <span className="font-mono text-xs text-muted-foreground">
                  {spec.id}
                </span>
              </div>
              {spec.description ? (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {spec.description}
                </p>
              ) : null}
              <div className="text-xs text-muted-foreground">
                数据:{describeSource(spec)} · 呈现:{describeView(spec)}
              </div>
            </div>
          ) : null}
        </div>

        <DialogFooter>
          {spec ? (
            <>
              <Button
                variant="outline"
                size="sm"
                disabled={installing}
                onClick={() => setSpec(null)}
              >
                重新生成
              </Button>
              <Button
                size="sm"
                disabled={installing || busy}
                onClick={() => void install()}
              >
                {installing ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <Sparkles />
                )}
                安装并添加
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
                取消
              </Button>
              <Button
                size="sm"
                disabled={generating || !intent.trim() || busy || !aiConfigured}
                onClick={() => void generate()}
              >
                {generating ? <Loader2 className="animate-spin" /> : <Sparkles />}
                {aiConfigured ? "生成规格" : "先去设置配好模型"}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
