"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Folder, FolderPlus, RefreshCw, X } from "lucide-react";

import type {
  AgentSettingsView,
  AllowedDirectory,
  ClaudeCodeStatus,
} from "@/lib/agents-api.types";
import {
  fetchAgentSettings,
  saveAllowedDirectories,
} from "@/lib/agents-api.client";
import { Badge } from "@openbuddy/ui/components/badge";
import { Button } from "@openbuddy/ui/components/button";
import { Input } from "@openbuddy/ui/components/input";
import { cn } from "@openbuddy/ui/lib/utils";

function describe(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

/** `/Users/mo/code` reads as `~/code`. */
function shorten(path: string): string {
  return path.replace(/^\/Users\/[^/]+(?=\/|$)/, "~");
}

const TONE: Record<ClaudeCodeStatus["state"], string> = {
  ok: "bg-calm",
  "not-logged-in": "bg-destructive",
  "not-installed": "bg-destructive",
  unknown: "bg-muted-foreground/50",
};

const TONE_TEXT: Record<ClaudeCodeStatus["state"], string> = {
  ok: "可以用",
  "not-logged-in": "没有登录",
  "not-installed": "没有安装",
  unknown: "还在检测",
};

/**
 * Where agents may work: whether the local Claude Code is usable, and the
 * directories a person is willing to open to it.
 */
export function AgentSettingsForm() {
  const [settings, setSettings] = useState<AgentSettingsView | null>(null);
  const [claudeCode, setClaudeCode] = useState<ClaudeCodeStatus>({
    state: "unknown",
    version: null,
    checkedAt: null,
  });
  const [claudeCodeNote, setClaudeCodeNote] = useState("");
  const [checking, setChecking] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reads once on mount. State changes happen after the request answers, and
  // never once this form has gone away.
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        const body = await fetchAgentSettings();
        if (cancelled) return;
        setSettings(body.settings);
        setClaudeCode(body.claudeCode);
        setClaudeCodeNote(body.claudeCodeNote);
        setLoadError(null);
      } catch (cause) {
        if (!cancelled) setLoadError(describe(cause));
      } finally {
        if (!cancelled) setChecking(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, []);

  /** On demand, from the button: whatever is on screen stays until the answer comes. */
  const load = async (force = false) => {
    setChecking(true);
    try {
      const body = await fetchAgentSettings({ force });
      setSettings(body.settings);
      setClaudeCode(body.claudeCode);
      setClaudeCodeNote(body.claudeCodeNote);
      setLoadError(null);
    } catch (cause) {
      setLoadError(describe(cause));
    } finally {
      setChecking(false);
    }
  };

  const save = async (paths: string[]) => {
    setBusy(true);
    setError(null);
    try {
      setSettings(await saveAllowedDirectories(paths));
    } catch (cause) {
      setError(describe(cause));
    } finally {
      setBusy(false);
    }
  };

  const add = (event: FormEvent) => {
    event.preventDefault();
    const path = draft.trim();
    if (!path || busy || !settings) return;
    setDraft("");
    void save([...settings.allowedDirectories.map((entry) => entry.path), path]);
  };

  const remove = (path: string) => {
    if (busy || !settings) return;
    void save(settings.allowedDirectories.filter((entry) => entry.path !== path).map((entry) => entry.path));
  };

  const directories = settings?.allowedDirectories ?? [];

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
      <div className="flex h-11 shrink-0 items-center gap-3 border-b border-border px-4">
        <h2 className="text-sm font-semibold text-foreground">Agent 连接与目录</h2>
        <span className="text-xs text-muted-foreground">
          工作台把任务交给本机的 Claude Code,只在下面这些目录里工作
        </span>
      </div>

      <div className="space-y-5 px-4 py-4">
        {loadError ? (
          <p className="rounded-md bg-destructive/8 px-3 py-2 text-[13px] text-destructive">
            没能读取 Agent 设置:{loadError}
            <button
              type="button"
              onClick={() => void load(true)}
              className="ml-2 cursor-pointer font-medium underline underline-offset-4"
            >
              重试
            </button>
          </p>
        ) : null}

        <div className="flex items-start gap-3">
          <span
            aria-hidden
            className={`mt-1.5 size-2 shrink-0 rounded-full ${TONE[claudeCode.state]}`}
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-[13px] leading-5 font-medium text-foreground">
                Claude Code
              </span>
              <Badge size="sm">{TONE_TEXT[claudeCode.state]}</Badge>
            </div>
            <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
              {claudeCodeNote}
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            disabled={checking || busy}
            onClick={() => void load(true)}
            className="gap-1.5"
          >
            <RefreshCw className={cn("size-3.5", checking && "animate-spin")} strokeWidth={1.8} />
            重新检测
          </Button>
        </div>

        <div className="space-y-2.5">
          <div>
            <h3 className="text-[13px] leading-5 font-medium text-foreground">
              允许开放的目录
            </h3>
            <p className="text-xs leading-5 text-muted-foreground">
              Agent 只能在这些目录或它们的子目录里工作。每个工作台再从中选一个作为它的工作目录。
            </p>
          </div>

          {directories.length > 0 ? (
            <ul className="overflow-hidden rounded-lg border border-border">
              {directories.map((entry: AllowedDirectory) => (
                <li
                  key={entry.path}
                  className="flex items-center gap-2.5 border-b border-border px-3 py-2 last:border-b-0"
                >
                  <Folder className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.6} />
                  <span className="min-w-0 flex-1 truncate text-[13px] text-foreground">
                    {shorten(entry.path)}
                  </span>
                  {!entry.exists ? (
                    <Badge tone="danger" appearance="tinted" size="sm">
                      目录不存在
                    </Badge>
                  ) : null}
                  {entry.containsDataDirectory ? (
                    <Badge
                      tone="warning"
                      appearance="tinted"
                      size="sm"
                      title="这个目录里有 OpenBuddy 的数据文件夹(存着模型 Key)。默认禁止 Agent 读它,但批准它执行命令之后,它仍可能用命令读到。"
                    >
                      含 OpenBuddy 数据
                    </Badge>
                  ) : null}
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`不再开放 ${shorten(entry.path)}`}
                    disabled={busy}
                    onClick={() => remove(entry.path)}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <X className="size-3.5" strokeWidth={1.8} />
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-[13px] text-muted-foreground">
              还没有开放任何目录。加一个项目目录,工作台才能把任务交出去。
            </p>
          )}

          <form onSubmit={add} className="flex max-w-xl items-center gap-2">
            <Input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="~/projects/某个项目"
              aria-label="要开放的目录"
              disabled={busy || !settings}
            />
            <Button type="submit" variant="outline" disabled={busy || !draft.trim() || !settings} className="gap-1.5">
              <FolderPlus className="size-3.5" strokeWidth={1.8} />
              添加
            </Button>
          </form>

          {error ? (
            <p className="text-xs leading-5 text-destructive">{error}</p>
          ) : null}

          <p className="text-xs leading-5 text-muted-foreground">
            整个磁盘、用户主目录,以及 OpenBuddy 自己的数据目录不会被接受。到某个工作台的「更多 → 工作目录」里选一个具体的目录,它才会开始接真实任务。
          </p>
        </div>
      </div>
    </section>
  );
}
