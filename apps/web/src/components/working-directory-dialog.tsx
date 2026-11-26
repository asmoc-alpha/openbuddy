"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Folder } from "lucide-react";

import type {
  AllowedDirectory,
  ClaudeCodeStatus,
  WorkingDirectory,
} from "@/lib/agents-api.types";
import {
  clearWorkingDirectory,
  fetchAgentSettings,
  fetchWorkingDirectory,
  saveWorkingDirectory,
} from "@/lib/agents-api.client";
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
import { Input } from "@openbuddy/ui/components/input";
import { cn } from "@openbuddy/ui/lib/utils";

function describe(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

function shorten(path: string): string {
  return path.replace(/^\/Users\/[^/]+(?=\/|$)/, "~");
}

/**
 * Points a workbench at a directory. That is the switch by which it stops
 * showing a sample and starts handing real tasks to a real agent.
 */
export function WorkingDirectoryDialog({
  open,
  onOpenChange,
  workspaceId,
  onChanged,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
  /** Called after the directory changed, so the workbench can look again. */
  onChanged: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {open ? (
          <WorkingDirectoryBody
            workspaceId={workspaceId}
            onChanged={onChanged}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

/** Mounted afresh every time the dialog opens, so it always starts by reading the settings. */
function WorkingDirectoryBody({
  workspaceId,
  onChanged,
  onClose,
}: {
  workspaceId: string;
  onChanged: () => void;
  onClose: () => void;
}) {
  const [current, setCurrent] = useState<WorkingDirectory | null>(null);
  const [allowed, setAllowed] = useState<AllowedDirectory[]>([]);
  const [claudeCode, setClaudeCode] = useState<ClaudeCodeStatus | null>(null);
  const [claudeCodeNote, setClaudeCodeNote] = useState("");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState<"load" | "save" | "clear" | null>("load");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void Promise.all([fetchWorkingDirectory(workspaceId), fetchAgentSettings()])
      .then(([directory, agents]) => {
        setCurrent(directory.workingDirectory);
        setAllowed(directory.allowedDirectories);
        setClaudeCode(agents.claudeCode);
        setClaudeCodeNote(agents.claudeCodeNote);
      })
      .catch((cause: unknown) => setError(describe(cause)))
      .finally(() => setBusy(null));
  }, [workspaceId]);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const path = draft.trim();
    if (!path) return;
    setBusy("save");
    setError(null);
    try {
      setCurrent(await saveWorkingDirectory(workspaceId, path));
      setDraft("");
      onChanged();
    } catch (cause) {
      setError(describe(cause));
    } finally {
      setBusy(null);
    }
  };

  const clear = async () => {
    setBusy("clear");
    setError(null);
    try {
      await clearWorkingDirectory(workspaceId);
      setCurrent(null);
      onChanged();
    } catch (cause) {
      setError(describe(cause));
    } finally {
      setBusy(null);
    }
  };

  const agentReady = claudeCode?.state === "ok";
  const working = busy !== null;

  return (
    <>
      <DialogHeader>
        <DialogTitle>工作目录</DialogTitle>
        <DialogDescription>
          设置之后,这个工作台的任务会交给本机的 Claude Code,在所选目录里执行。不设置则保持演示状态。
        </DialogDescription>
      </DialogHeader>

      {claudeCode ? (
        <div className="flex items-center gap-2 text-[13px]">
          <span
            aria-hidden
            className={
              agentReady
                ? "size-2 shrink-0 rounded-full bg-calm"
                : "size-2 shrink-0 rounded-full bg-destructive"
            }
          />
          <span className="shrink-0 font-medium text-foreground">Claude Code</span>
          <span className={cn("truncate", agentReady ? "text-muted-foreground" : "text-destructive")}>
            {claudeCodeNote}
          </span>
        </div>
      ) : null}

      {current ? (
        <div className="space-y-1.5">
          <div className="ob-overline">当前</div>
          <div className="flex items-center gap-2.5 rounded-lg border border-border px-3 py-2">
            <Folder className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.6} />
            <span
              className="min-w-0 flex-1 truncate text-[13px] text-foreground"
              title={current.workingDirectory}
            >
              {shorten(current.workingDirectory)}
            </span>
            {!current.exists ? (
              <Badge tone="danger" appearance="tinted" size="sm">
                目录不存在
              </Badge>
            ) : null}
            {!current.allowed ? (
              <Badge tone="danger" appearance="tinted" size="sm">
                已不在允许清单内
              </Badge>
            ) : null}
            <Button
              variant="ghost"
              size="sm"
              disabled={working}
              onClick={() => void clear()}
            >
              {busy === "clear" ? "清除中…" : "清除"}
            </Button>
          </div>
          <p className="text-xs leading-5 text-muted-foreground">
            清除后回到演示状态;已经做过的任务记录会保留。
          </p>
        </div>
      ) : null}

      <form onSubmit={(event) => void save(event)} className="space-y-2.5">
        <div className="ob-overline">设为工作目录</div>
        {allowed.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {allowed.map((entry) => (
              <button
                key={entry.path}
                type="button"
                disabled={working}
                onClick={() => setDraft(entry.path)}
                className="h-6 cursor-pointer rounded-full border border-border px-2.5 text-xs text-secondary-foreground shadow-xs transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-default disabled:opacity-50"
              >
                {shorten(entry.path)}
              </button>
            ))}
          </div>
        ) : null}
        <div className="flex items-center gap-2">
          <Input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={
              busy === "load" ? "正在读取…" : "~/projects/某个项目,或其中更深的目录"
            }
            aria-label="工作目录"
            disabled={working}
          />
          <Button type="submit" disabled={working || !draft.trim()} className="shrink-0">
            {busy === "save" ? "保存中…" : "保存"}
          </Button>
        </div>
        {busy === "load" ? null : allowed.length === 0 ? (
          <p className="text-xs leading-5 text-muted-foreground">
            还没有开放任何目录。先到
            <Link
              href="/settings"
              className="mx-1 font-medium text-primary underline underline-offset-4"
            >
              设置页
            </Link>
            添加。
          </p>
        ) : null}
        {error ? <p className="text-xs leading-5 text-destructive">{error}</p> : null}
      </form>

      <DialogFooter className="items-center sm:justify-between">
        <Link
          href="/settings"
          className="text-xs text-muted-foreground underline underline-offset-4 transition-colors hover:text-foreground"
        >
          管理允许的目录
        </Link>
        <Button variant="outline" onClick={onClose}>
          关闭
        </Button>
      </DialogFooter>
    </>
  );
}
