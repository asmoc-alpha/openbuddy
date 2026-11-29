"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  GitCompareArrows,
  RotateCcw,
  Settings,
  Wand2,
} from "lucide-react";

import type { EntityRef } from "@openbuddy/core/client";
import { Badge } from "@openbuddy/ui/components/badge";
import { Button } from "@openbuddy/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@openbuddy/ui/components/dialog";
import { ScrollArea } from "@openbuddy/ui/components/scroll-area";

import { useWorkspaceRuntime } from "@/hooks/use-workspace-runtime";
import type { SetupCatalogPlugin } from "@/lib/setup-api.client";
import { PatchDiff } from "@/components/personalization/patch-diff";
import { BrandMark } from "@/components/brand-mark";

import { SetupCanvas } from "./setup-canvas";
import type { GeneratedWidgetSpec } from "@openbuddy/core/client";

import { SetupChat, type SetupChatMessage } from "./setup-chat";
import { SetupEntry } from "./setup-entry";
import { useSetupDraft, type SetupInitial } from "./use-setup-draft";

const LOADING_STEPS = [
  "理解你的工作方式",
  "从目录选择插件",
  "组装布局与 Agent",
  "通过校验链",
];

/** 这些错误是"配置问题",值得直接给一个去设置页的入口。 */
const AI_CONFIG_ERROR_CODES = new Set([
  "ai-not-configured",
  "ai-model-not-found",
]);

export function SetupRoom({
  catalog,
  initial,
  aiConfigured = true,
  generatedSpecs = [],
}: {
  catalog: SetupCatalogPlugin[];
  initial: SetupInitial | null;
  aiConfigured?: boolean;
  /** Agent-installed widget specs, usable in the draft and the picker. */
  generatedSpecs?: GeneratedWidgetSpec[];
}) {
  const router = useRouter();
  const draft = useSetupDraft(initial);
  const previewId = draft.workspaceId ?? "setup-preview";
  const { runtime } = useWorkspaceRuntime(previewId, draft.hasDraft);
  const [selection, setSelection] = useState<EntityRef | null>(null);
  const [messages, setMessages] = useState<SetupChatMessage[]>(() => [
    {
      id: 1,
      role: "assistant",
      text: initial
        ? "已载入当前配置。直接告诉我怎么改,或在画布上配置、替换、移除面板。"
        : "你好,我是 OpenBuddy。选一个工作方式,或者告诉我你平时做什么,我先搭一版草稿,之后随时可以改。",
    },
  ]);
  const [diffOpen, setDiffOpen] = useState(false);
  const grantsOpen = draft.pendingGrants.length > 0;

  const push = (role: SetupChatMessage["role"], text: string) => {
    setMessages((prev) => [
      ...prev,
      { id: prev.length + 1, role, text },
    ]);
  };

  const send = async (text: string) => {
    const content = text.trim();
    if (!content || draft.busy) return;
    push("user", content);
    const result = draft.hasDraft
      ? await draft.edit(content)
      : await draft.start(content);
    if (result.ok) {
      setSelection(null);
      push(
        "assistant",
        result.summary
          ? `搭好了:${result.summary}`
          : "已更新草稿。",
      );
    } else if (result.message) {
      push("assistant", `没能完成:${result.message}`);
    }
  };

  const activate = async (confirmGrants = false) => {
    const result = await draft.activate(confirmGrants);
    if (!result) return;
    router.push(`/w/${result.workspaceId}`);
    router.refresh();
  };

  const changedCount = draft.changedPaths.length;
  const inConfigMode = Boolean(initial);
  // The conversation panel joins once there is something to talk about: the
  // empty room shows a single entry, not two places to type.
  const chatVisible = draft.hasDraft || draft.busy;

  return (
    <div className="flex h-svh flex-col bg-card">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b pr-3 pl-3">
        <BrandMark />
        <span className="text-[13px] font-semibold">OpenBuddy</span>
        <span className="text-muted-foreground/50" aria-hidden>
          /
        </span>
        <span className="text-[13px] text-secondary-foreground">
          配置你的工作台
        </span>
        <Badge size="sm">{inConfigMode ? "配置模式" : "草稿"}</Badge>
        {draft.workspace?.title ? (
          <>
            <span className="text-muted-foreground/50" aria-hidden>
              /
            </span>
            <span className="max-w-56 truncate text-[13px] font-medium">
              {draft.workspace.title}
            </span>
          </>
        ) : null}

        <div className="ml-auto flex items-center gap-1.5">
          <Button variant="ghost" size="icon-sm" asChild>
            <Link href="/settings" aria-label="模型设置">
              <Settings />
            </Link>
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!draft.canUndo || draft.busy}
            onClick={draft.undo}
          >
            <RotateCcw />
            撤销
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={draft.patch.length === 0}
            onClick={() => setDiffOpen(true)}
          >
            <GitCompareArrows />
            查看改动{changedCount > 0 ? ` · ${changedCount}` : ""}
          </Button>
          <Button
            size="sm"
            disabled={!draft.hasDraft || draft.busy}
            onClick={() => void activate(false)}
          >
            <Wand2 />
            {inConfigMode ? "保存配置" : "启用工作台"}
          </Button>
        </div>
      </header>

      {!aiConfigured ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-destructive/8 px-4 py-1.5 text-[13px] text-destructive">
          <span>当前没有可用的模型,生成会失败。</span>
          <Link
            href="/settings?next=setup"
            className="font-medium underline underline-offset-4"
          >
            去配置模型
          </Link>
        </div>
      ) : null}

      {draft.error ? (
        <div className="flex items-center justify-between gap-3 border-b bg-destructive/8 px-4 py-1.5 text-[13px] text-destructive">
          <span className="truncate">
            {draft.error}
            {draft.errorIssues.length > 0
              ? `(${draft.errorIssues.length} 个校验问题)`
              : ""}
          </span>
          <span className="flex shrink-0 items-center gap-2">
            {AI_CONFIG_ERROR_CODES.has(draft.errorCode ?? "") ? (
              <Link
                href="/settings?next=setup"
                className="font-medium underline underline-offset-4"
              >
                去配置模型
              </Link>
            ) : null}
            <Button
              size="sm"
              variant="ghost"
              onClick={draft.clearError}
            >
              知道了
            </Button>
          </span>
        </div>
      ) : null}

      <main
        className={
          chatVisible
            ? "grid min-h-0 flex-1 grid-cols-1 divide-x divide-border lg:grid-cols-[minmax(0,1fr)_400px]"
            : "grid min-h-0 flex-1"
        }
      >
        <div className="min-h-0">
          {draft.hasDraft && draft.workspace && draft.root ? (
            <SetupCanvas
              workspace={draft.workspace}
              root={draft.root}
              runtime={runtime}
              selection={selection}
              onSelect={setSelection}
              catalog={catalog}
              busy={draft.busy}
              warnings={draft.warnings}
              onCompose={draft.compose}
              generatedSpecs={generatedSpecs}
              aiConfigured={aiConfigured}
            />
          ) : draft.busy ? (
            <BuildingDraft />
          ) : (
            <div className="app-canvas h-full">
              <SetupEntry onSubmit={(text) => void send(text)} busy={draft.busy} />
            </div>
          )}
        </div>

        {chatVisible ? (
          <SetupChat
            messages={messages}
            agents={runtime.agents}
            busy={draft.busy}
            disabled={false}
            onSend={(text) => void send(text)}
          />
        ) : null}
      </main>

      <Dialog open={diffOpen} onOpenChange={setDiffOpen}>
        <DialogContent className="max-h-[80vh] sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>本次改动</DialogTitle>
            <DialogDescription>
              {draft.summary ?? "尚未生成 diff"}
            </DialogDescription>
          </DialogHeader>
          <ScrollArea className="max-h-[58vh]">
            <div className="space-y-3 pr-3">
              {draft.changedPaths.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {draft.changedPaths.map((path) => (
                    <Badge
                      key={path}
                      className="h-5 font-mono text-[11px]"
                    >
                      {path}
                    </Badge>
                  ))}
                </div>
              ) : null}
              {draft.patch.length > 0 ? (
                <PatchDiff
                  patch={
                    draft.patch as unknown as Parameters<
                      typeof PatchDiff
                    >[0]["patch"]
                  }
                />
              ) : (
                <p className="text-[13px] text-muted-foreground">
                  首次生成没有基准 diff;之后每次修改都会显示字段级变化。
                </p>
              )}
            </div>
          </ScrollArea>
        </DialogContent>
      </Dialog>

      <Dialog
        open={grantsOpen}
        onOpenChange={(open) => {
          if (!open) draft.dismissGrants();
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>需要新增授权</DialogTitle>
            <DialogDescription>
              保存这份配置会给工作台增加以下能力。确认后才会写入实例。
            </DialogDescription>
          </DialogHeader>
          <ul className="overflow-hidden rounded-lg border border-border">
            {draft.pendingGrants.map((grant) => (
              <li
                key={grant}
                className="border-b border-border px-3 py-2 font-mono text-xs last:border-b-0"
              >
                {grant}
              </li>
            ))}
          </ul>
          <DialogFooter>
            <Button variant="outline" onClick={() => draft.dismissGrants()}>
              取消
            </Button>
            <Button onClick={() => void activate(true)}>确认并保存</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/**
 * A wireframe of a desk being assembled. It stands in for the ten-odd seconds
 * the model needs, so the room does not go blank while it works.
 */
function BuildingDraft() {
  const blocks = [
    "w-1/4",
    "flex-1",
    "w-1/5",
  ];

  return (
    <div className="flex h-full items-center justify-center p-8">
      <div className="w-full max-w-3xl">
        <div className="flex h-9 items-center gap-2.5 border-b px-3">
          <BrandMark className="size-5 animate-pulse" />
          <span className="text-[13px] font-medium text-foreground">
            OpenBuddy 正在搭建工作台
          </span>
          <span className="ml-auto text-xs text-muted-foreground">
            真实模型生成,通常十几秒
          </span>
        </div>
        <div className="flex h-64 divide-x divide-border border-x border-b">
          {blocks.map((width, column) => (
            <div
              key={column}
              className={`${width} flex flex-col gap-2.5 bg-card p-3`}
            >
              {[70, 50, 90, 60, 80, 45].map((w, row) => (
                <span
                  key={row}
                  className="h-3 animate-pulse rounded bg-muted"
                  style={{
                    width: `${w}%`,
                    animationDelay: `${column * 120 + row * 90}ms`,
                  }}
                />
              ))}
            </div>
          ))}
        </div>
        <ol className="mt-5 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-muted-foreground sm:grid-cols-4">
          {LOADING_STEPS.map((step) => (
            <li key={step} className="flex items-center gap-1.5">
              <span className="size-1.5 shrink-0 animate-pulse rounded-full bg-primary" />
              <span className="truncate">{step}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
