"use client";

import { useEffect, useRef, useState } from "react";
import { History, Sparkles, Wand2 } from "lucide-react";

import type {
  SnapshotMeta,
  WorkspaceEditProposal,
} from "@openbuddy/core/client";
import { Badge } from "@openbuddy/ui/components/badge";
import { Button } from "@openbuddy/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@openbuddy/ui/components/dialog";
import { Input } from "@openbuddy/ui/components/input";
import { ScrollArea } from "@openbuddy/ui/components/scroll-area";
import { Separator } from "@openbuddy/ui/components/separator";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@openbuddy/ui/components/tabs";
import { Textarea } from "@openbuddy/ui/components/textarea";
import { cn } from "@openbuddy/ui/lib/utils";

import type { WorkspaceSession } from "@/hooks/use-workspace-session";
import { WorkspaceApiError } from "@/lib/workspace-api.client";

import { PatchDiff } from "./patch-diff";

const SAMPLE_INTENTS = [
  "把主题色改成 #0ea5e9",
  "换成蓝色",
  "紧凑一点",
  "加一个审计 Agent",
  "把工作台改名为 我的编码台",
];

const ACCENT_PRESETS = [
  { label: "蓝", value: "#0ea5e9" },
  { label: "绿", value: "#10b981" },
  { label: "紫", value: "#8b5cf6" },
  { label: "橙", value: "#f97316" },
  { label: "红", value: "#ef4444" },
  { label: "青", value: "#06b6d4" },
  { label: "粉", value: "#ec4899" },
];

type Feedback = { kind: "error" | "success"; text: string };

function describeError(error: unknown): string {
  if (error instanceof WorkspaceApiError) {
    const issues = error.issues
      .slice(0, 2)
      .map((issue) => issue.message)
      .join(";");
    return issues ? `${error.message}(${issues})` : error.message;
  }
  return error instanceof Error ? error.message : String(error);
}

export function PersonalizationDialog({
  open,
  onOpenChange,
  session,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  session: WorkspaceSession;
}) {
  const [intent, setIntent] = useState("");
  const [accent, setAccent] = useState(
    session.workspace.settings?.accentColor ?? "#0ea5e9",
  );
  const [density, setDensity] = useState<"compact" | "comfortable">(
    session.workspace.settings?.density ?? "comfortable",
  );
  const [proposal, setProposal] = useState<WorkspaceEditProposal | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    // Reset only when the dialog transitions to open; later workspace updates
    // (e.g. a successful apply) must not wipe the success message.
    if (open && !wasOpen.current) {
      setAccent(session.workspace.settings?.accentColor ?? "#0ea5e9");
      setDensity(session.workspace.settings?.density ?? "comfortable");
      setProposal(null);
      setFeedback(null);
    }
    wasOpen.current = open;
  }, [
    open,
    session.workspace.settings?.accentColor,
    session.workspace.settings?.density,
  ]);

  const history = [...session.history].sort(
    (left, right) => right.revision - left.revision,
  );

  const runProposal = async (
    action: () => Promise<WorkspaceEditProposal>,
  ): Promise<void> => {
    setBusy(true);
    setFeedback(null);
    setProposal(null);
    try {
      setProposal(await action());
    } catch (error) {
      setFeedback({ kind: "error", text: describeError(error) });
    } finally {
      setBusy(false);
    }
  };

  const applyProposal = async (): Promise<void> => {
    if (!proposal) return;
    setBusy(true);
    setFeedback(null);
    try {
      const snapshot = await session.applyProposal(proposal.id);
      setProposal(null);
      setAccent(snapshot.workspace.settings?.accentColor ?? "#0ea5e9");
      setDensity(
        snapshot.workspace.settings?.density ?? "comfortable",
      );
      setFeedback({
        kind: "success",
        text: `已应用,当前 revision ${snapshot.revision}`,
      });
    } catch (error) {
      setFeedback({ kind: "error", text: describeError(error) });
    } finally {
      setBusy(false);
    }
  };

  const rollbackTo = async (revision: number): Promise<void> => {
    if (!window.confirm(`回到 revision ${revision}?之后的改动会被后续编辑覆盖。`)) {
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const snapshot = await session.rollback(revision);
      setProposal(null);
      setAccent(snapshot.workspace.settings?.accentColor ?? "#0ea5e9");
      setDensity(
        snapshot.workspace.settings?.density ?? "comfortable",
      );
      setFeedback({
        kind: "success",
        text: `已回到 revision ${snapshot.revision}`,
      });
    } catch (error) {
      setFeedback({ kind: "error", text: describeError(error) });
    } finally {
      setBusy(false);
    }
  };

  const resetToTemplate = async (): Promise<void> => {
    if (!window.confirm("重置为模板初始版本?当前个性化状态会保留在历史中。")) {
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const snapshot = await session.reset();
      setProposal(null);
      setAccent(snapshot.workspace.settings?.accentColor ?? "#0ea5e9");
      setDensity(
        snapshot.workspace.settings?.density ?? "comfortable",
      );
      setFeedback({
        kind: "success",
        text: `已重置为模板,revision ${snapshot.revision}`,
      });
    } catch (error) {
      setFeedback({ kind: "error", text: describeError(error) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] overflow-hidden sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Wand2 className="size-4" />
            个性化工作台
          </DialogTitle>
          <DialogDescription>
            AI 改造与手动设置产出同一条可校验、可回滚的 revision。
            当前为确定性 mock 编辑器,不会调用模型。
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="max-h-[66vh] pr-3">
          <div className="space-y-4">
            <Tabs defaultValue="ai">
              <TabsList>
                <TabsTrigger value="ai">AI 改造</TabsTrigger>
                <TabsTrigger value="manual">手动配置</TabsTrigger>
              </TabsList>

              <TabsContent value="ai" className="space-y-3 pt-2">
                <Textarea
                  value={intent}
                  onChange={(event) => setIntent(event.target.value)}
                  placeholder="例如:把主题色改成 #0ea5e9 / 紧凑一点 / 加一个审计 Agent"
                  rows={3}
                />
                <div className="flex flex-wrap gap-1.5">
                  {SAMPLE_INTENTS.map((sample) => (
                    <Button
                      key={sample}
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-6 rounded-full px-2.5 font-normal text-secondary-foreground"
                      onClick={() => setIntent(sample)}
                    >
                      {sample}
                    </Button>
                  ))}
                </div>
                <Button
                  size="sm"
                  disabled={busy || intent.trim().length === 0}
                  onClick={() => runProposal(() => session.proposeIntent(intent))}
                >
                  <Sparkles />
                  生成改造
                </Button>
              </TabsContent>

              <TabsContent value="manual" className="space-y-4 pt-2">
                <div className="space-y-2">
                  <div className="text-xs font-medium text-muted-foreground">
                    主题色
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {ACCENT_PRESETS.map((preset) => (
                      <button
                        key={preset.value}
                        type="button"
                        aria-label={preset.label}
                        onClick={() => setAccent(preset.value)}
                        className={cn(
                          "size-6 cursor-pointer rounded-full transition-transform hover:scale-110",
                          accent === preset.value
                            ? "ring-2 ring-foreground ring-offset-2 ring-offset-card"
                            : "ring-0",
                        )}
                        style={{ backgroundColor: preset.value }}
                      />
                    ))}
                    <Input
                      value={accent}
                      onChange={(event) => setAccent(event.target.value)}
                      className="h-8 w-32 font-mono text-xs"
                      aria-label="主题色 hex"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-medium text-muted-foreground">
                    密度
                  </div>
                  <div className="flex gap-1.5">
                    {(["comfortable", "compact"] as const).map((option) => (
                      <Button
                        key={option}
                        type="button"
                        size="sm"
                        variant={density === option ? "default" : "outline"}
                        onClick={() => setDensity(option)}
                      >
                        {option === "comfortable" ? "舒适" : "紧凑"}
                      </Button>
                    ))}
                  </div>
                </div>

                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    runProposal(() =>
                      session.proposeSettings({
                        accentColor: accent,
                        density,
                      }),
                    )
                  }
                >
                  生成设置改动
                </Button>
              </TabsContent>
            </Tabs>

            {feedback ? (
              <p
                className={cn(
                  "rounded-md px-3 py-2 text-[13px] leading-relaxed",
                  feedback.kind === "error"
                    ? "bg-destructive/8 text-destructive"
                    : "bg-[color-mix(in_oklch,var(--calm)_12%,transparent)] text-calm-ink",
                )}
              >
                {feedback.text}
              </p>
            ) : null}

            {proposal ? (
              <section className="space-y-2.5 rounded-xl border border-border bg-card p-4 shadow-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[13px] font-semibold text-foreground">{proposal.summary}</p>
                    <p className="text-xs text-muted-foreground">
                      source: {proposal.source} · base revision{" "}
                      {proposal.baseRevision}
                    </p>
                  </div>
                  <Badge tone="accent" appearance="tinted" size="sm">待确认</Badge>
                </div>

                <div className="flex flex-wrap gap-1">
                  {proposal.changedPaths.map((path) => (
                    <Badge
                      key={path}
                      className="h-5 font-mono text-[11px]"
                    >
                      {path}
                    </Badge>
                  ))}
                </div>

                <PatchDiff patch={proposal.patch} />

                {proposal.warnings.length > 0 ? (
                  <p className="text-xs text-urgent-ink">
                    {proposal.warnings.length} 条警告
                  </p>
                ) : null}

                <div className="flex gap-2">
                  <Button size="sm" disabled={busy} onClick={applyProposal}>
                    应用更改
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => setProposal(null)}
                  >
                    放弃
                  </Button>
                </div>
              </section>
            ) : null}

            <Separator />

            <section className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[13px] font-semibold text-foreground">
                  <History className="size-4 text-muted-foreground" strokeWidth={1.6} />
                  历史
                  {session.template ? (
                    <span className="text-xs font-normal text-muted-foreground">
                      · 模板 {session.template.name} v
                      {session.template.version}
                    </span>
                  ) : null}
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={resetToTemplate}
                >
                  重置为模板
                </Button>
              </div>

              <ul className="overflow-hidden rounded-lg border border-border">
                {history.map((entry) => (
                  <HistoryRow
                    key={entry.revision}
                    entry={entry}
                    current={entry.revision === session.revision}
                    busy={busy}
                    onRollback={() => rollbackTo(entry.revision)}
                  />
                ))}
              </ul>
            </section>
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}

function HistoryRow({
  entry,
  current,
  busy,
  onRollback,
}: {
  entry: SnapshotMeta;
  current: boolean;
  busy: boolean;
  onRollback: () => void;
}) {
  return (
    <li className="flex items-center justify-between gap-3 border-b border-border px-3 py-2 last:border-b-0">
      <div className="min-w-0">
        <div className="flex items-center gap-1.5 text-xs">
          <span className="font-mono text-secondary-foreground">rev {entry.revision}</span>
          <Badge size="sm" className="h-5">
            {entry.by}
          </Badge>
          {current ? (
            <Badge tone="accent" appearance="tinted" size="sm" className="h-5">
              当前
            </Badge>
          ) : null}
        </div>
        <p className="truncate text-xs text-muted-foreground">
          {entry.intent ?? "模板初始版本"}
        </p>
      </div>
      {current ? null : (
        <Button
          size="sm"
          variant="outline"
          className="h-7 shrink-0 text-xs"
          disabled={busy}
          onClick={onRollback}
        >
          回到此版本
        </Button>
      )}
    </li>
  );
}
