"use client";

import { useRef, useState } from "react";
import { BrandMark } from "@/components/brand-mark";
import { Dot } from "@openbuddy/widgets";
import type { BuddyMemoryNote } from "@openbuddy/core/client";
import { cn } from "@openbuddy/ui/lib/utils";

/**
 * 与超级 Agent 的控制台:左边是对话(它做过的每件事挂在回答下面),
 * 右边是它的长期记忆(人可以删,Agent 只能追加)。
 */

interface BuddyActionView {
  tool: string;
  ok: boolean;
  summary: string;
}

interface BuddyMessage {
  id: number;
  role: "user" | "assistant";
  text: string;
  actions?: BuddyActionView[];
}

const TOOL_LABELS: Record<string, string> = {
  workbench_list: "查看工作台",
  workbench_snapshot: "查看工作台详情",
  workbench_compose: "编辑工作台",
  workbench_generate: "生成新工作台",
  workbench_set_home: "设为首页",
  widget_generate_install: "生成并安装面板",
  task_create: "创建任务",
  task_status: "查看任务",
  memory_write: "记住",
  memory_search: "翻记忆",
};

const KIND_LABELS: Record<BuddyMemoryNote["kind"], string> = {
  fact: "事实",
  decision: "决定",
  episode: "经过",
  preference: "偏好",
};

function ActionCard({ action }: { action: BuddyActionView }) {
  return (
    <div
      className={cn(
        "mt-1 flex max-w-[88%] items-start gap-2 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs leading-relaxed shadow-xs",
        action.ok ? "text-secondary-foreground" : "text-destructive",
      )}
    >
      <span
        className={cn(
          "mt-[3px] size-1.5 shrink-0 rounded-full",
          action.ok ? "bg-[var(--calm)]" : "bg-destructive",
        )}
      />
      <span className="min-w-0">
        <span className="font-medium">{TOOL_LABELS[action.tool] ?? action.tool}</span>
        {action.summary ? <span className="text-muted-foreground"> · {action.summary}</span> : null}
      </span>
    </div>
  );
}

export function BuddyConsole({
  initialNotes,
}: {
  initialNotes: BuddyMemoryNote[];
}) {
  const [notes, setNotes] = useState<BuddyMemoryNote[]>(initialNotes);
  const [messages, setMessages] = useState<BuddyMessage[]>([
    {
      id: 1,
      role: "assistant",
      text:
        "我是 OpenBuddy。可以让我:配置工作台(加面板、改布局、生成新工作台)、把需求派给 Claude Code、记住你的偏好和决定。做什么我都会留痕。",
    },
  ]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scroll = useRef<HTMLDivElement>(null);

  const send = async () => {
    const text = draft.trim();
    if (!text || busy) return;
    setDraft("");
    setBusy(true);
    setError(null);
    setMessages((prev) => [
      ...prev,
      { id: prev.length + 1, role: "user", text },
    ]);
    try {
      const response = await fetch("/api/buddy/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: text }),
      });
      const body = (await response.json()) as {
        say?: string;
        actions?: BuddyActionView[];
        error?: { message?: string };
      };
      if (!response.ok) {
        setError(body.error?.message ?? "这轮没跑起来,再试一次");
        return;
      }
      setMessages((prev) => [
        ...prev,
        {
          id: prev.length + 1,
          role: "assistant",
          text: body.say ?? "",
          actions: body.actions,
        },
      ]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
      requestAnimationFrame(() => {
        scroll.current?.scrollTo({ top: scroll.current.scrollHeight, behavior: "smooth" });
      });
    }
  };

  const removeNote = async (id: string) => {
    try {
      const response = await fetch(`/api/buddy/memory/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (response.ok) {
        setNotes((prev) => prev.filter((note) => note.id !== id));
      }
    } catch {
      // 删除失败就留着,不打断对话。
    }
  };

  const kindTone: Record<BuddyMemoryNote["kind"], "info" | "warning" | "success" | "neutral"> = {
    fact: "info",
    decision: "warning",
    episode: "success",
    preference: "neutral",
  };

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 divide-x divide-border lg:grid-cols-[minmax(0,1fr)_340px]">
      <div ref={scroll} className="flex min-h-0 flex-col overflow-y-auto">
        <div className="flex flex-1 flex-col gap-3 p-5">
          {messages.map((message) =>
            message.role === "user" ? (
              <div key={message.id} className="flex justify-end">
                <div className="max-w-[88%] rounded-lg bg-secondary px-3 py-2 text-[13px] leading-relaxed">
                  {message.text}
                </div>
              </div>
            ) : (
              <div key={message.id} className="flex gap-2.5">
                <BrandMark className="mt-px shrink-0" />
                <div className="min-w-0">
                  {message.text ? (
                    <p className="text-[13px] leading-relaxed text-foreground">
                      {message.text}
                    </p>
                  ) : null}
                  {(message.actions ?? []).map((action, index) => (
                    <ActionCard key={index} action={action} />
                  ))}
                </div>
              </div>
            ),
          )}
          {busy ? (
            <div className="flex items-center gap-2.5" aria-label="OpenBuddy 正在工作">
              <BrandMark className="animate-pulse" />
              <div className="flex items-center gap-1">
                {[0, 1, 2].map((index) => (
                  <span
                    key={index}
                    className="size-1.5 animate-pulse rounded-full bg-muted-foreground/60"
                    style={{ animationDelay: `${index * 180}ms` }}
                  />
                ))}
                <span className="ml-1.5 text-xs text-muted-foreground">工作中,可能要几十秒…</span>
              </div>
            </div>
          ) : null}
          {error ? (
            <p className="rounded-md bg-destructive/8 px-3 py-2 text-[13px] text-destructive">
              {error}
            </p>
          ) : null}
        </div>

        <div className="sticky bottom-0 border-t border-border bg-card px-4 py-3">
          <form
            className="flex h-10 items-center gap-2 rounded-lg border border-input pr-1 pl-3 transition-shadow focus-within:ring-[3px] focus-within:ring-primary/20"
            onSubmit={(event) => {
              event.preventDefault();
              void send();
            }}
          >
            <input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="让 OpenBuddy 做点什么:改工作台、派任务、记住偏好…"
              aria-label="对 OpenBuddy 说"
              maxLength={2000}
              disabled={busy}
              className="h-full min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-muted-foreground/70 disabled:opacity-60"
            />
            <button
              type="submit"
              aria-label="发送"
              disabled={busy || !draft.trim()}
              className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md bg-primary text-primary-foreground transition-opacity disabled:opacity-40"
            >
              ↑
            </button>
          </form>
        </div>
      </div>

      <aside className="hidden min-h-0 flex-col overflow-y-auto bg-card lg:flex">
        <div className="flex h-11 shrink-0 items-center gap-2 border-b border-border px-4">
          <span className="text-[13px] font-semibold">长期记忆</span>
          <span className="text-xs text-muted-foreground">{notes.length} 条</span>
          <span className="ml-auto flex items-center gap-1 text-xs text-muted-foreground">
            <Dot tone="success" /> 跨会话持久
          </span>
        </div>
        {notes.length === 0 ? (
          <p className="px-4 py-3 text-[13px] text-muted-foreground">
            还没有记忆。它会在对话里主动记下你的偏好与决定;任务完成后也会留下经过。
          </p>
        ) : (
          <ul className="divide-y divide-border/60">
            {notes.map((note) => (
              <li key={note.id} className="group px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-medium text-secondary-foreground">
                    {KIND_LABELS[note.kind]}
                  </span>
                  {note.tags?.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-border px-1.5 text-[11px] text-muted-foreground"
                    >
                      {tag}
                    </span>
                  ))}
                  <button
                    type="button"
                    aria-label={`删除记忆:${note.text.slice(0, 12)}`}
                    onClick={() => void removeNote(note.id)}
                    className="ml-auto cursor-pointer text-xs text-muted-foreground opacity-0 transition-opacity hover:text-destructive group-hover:opacity-100"
                  >
                    删除
                  </button>
                </div>
                <p className="mt-1 text-[13px] leading-relaxed text-foreground">{note.text}</p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {note.at.slice(0, 16).replace("T", " ")}
                  {note.workspaceId ? ` · ${note.workspaceId}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}
