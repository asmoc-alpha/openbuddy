"use client";

import { useState } from "react";
import { ArrowUp } from "lucide-react";

import type { HarnessAgent } from "@openbuddy/core/client";
import { cn } from "@openbuddy/ui/lib/utils";

import { BrandMark } from "@/components/brand-mark";
import { Dot } from "@openbuddy/widgets";

export interface SetupChatMessage {
  id: number;
  role: "assistant" | "user";
  text: string;
}

const CHIPS = [
  "把运行视图放到右边",
  "再加一个文档面板",
  "Agent 名单收起来",
  "重新生成一版更简洁的",
];

/**
 * The other half of the room: OpenBuddy, talking. It reads as a thread — a
 * face and a name for the assistant, a bubble for what you said — with the
 * things worth saying next held just above the composer.
 */
export function SetupChat({
  messages,
  agents,
  busy,
  disabled,
  onSend,
}: {
  messages: SetupChatMessage[];
  agents: HarnessAgent[];
  busy: boolean;
  disabled: boolean;
  onSend: (text: string) => void;
}) {
  const [input, setInput] = useState("");
  const external = agents.filter((agent) => agent.kind === "external");
  const locked = disabled || busy;

  return (
    <aside className="flex min-h-0 flex-col bg-card">
      <div className="pane-header">
        <span
          className={cn(
            "size-2 shrink-0 rounded-full",
            busy ? "animate-pulse bg-[var(--progress)]" : "bg-[var(--calm)]",
          )}
          aria-hidden
        />
        <span className="text-sm font-medium text-foreground">OpenBuddy</span>
        <span className="text-xs text-muted-foreground">
          {busy ? "正在搭建…" : "就绪"}
        </span>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="space-y-4 px-4 py-4">
          {messages.map((message) =>
            message.role === "user" ? (
              <div key={message.id} className="flex justify-end">
                <div className="max-w-[88%] rounded-lg bg-secondary px-3 py-2 text-[13px] leading-relaxed text-foreground">
                  {message.text}
                </div>
              </div>
            ) : (
              <div key={message.id} className="flex gap-2.5">
                <BrandMark className="mt-px" />
                <p className="min-w-0 text-[13px] leading-relaxed text-foreground">
                  {message.text}
                </p>
              </div>
            ),
          )}
          {busy ? (
            <div className="flex gap-2.5" aria-label="正在生成">
              <BrandMark className="mt-px animate-pulse" />
              <span className="flex h-5 items-center gap-1" aria-hidden>
                {[0, 1, 2].map((dot) => (
                  <span
                    key={dot}
                    className="size-1.5 animate-pulse rounded-full bg-muted-foreground/60"
                    style={{ animationDelay: `${dot * 180}ms` }}
                  />
                ))}
              </span>
            </div>
          ) : null}
        </div>
      </div>

      <div className="shrink-0 space-y-2.5 border-t px-4 pt-3 pb-3">
        {external.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-0.5 text-xs text-muted-foreground">本机 Agent</span>
            {external.map((agent) => (
              <span
                key={agent.id}
                title={agent.connectorType}
                className="inline-flex h-5 items-center gap-1.5 rounded-full border border-border px-2 text-[11px] font-medium text-secondary-foreground shadow-xs"
              >
                <Dot
                  tone={
                    agent.health === "ok"
                      ? "success"
                      : agent.health === "degraded"
                        ? "warning"
                        : "neutral"
                  }
                />
                {agent.name}
              </span>
            ))}
          </div>
        ) : null}

        <div className="flex flex-wrap gap-1.5">
          {CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={locked}
              onClick={() => onSend(chip)}
              className="h-6 cursor-pointer rounded-full border border-border px-2.5 text-xs text-secondary-foreground shadow-xs transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-default disabled:opacity-50"
            >
              {chip}
            </button>
          ))}
        </div>

        <form
          className="flex h-10 items-center gap-2 rounded-lg border border-input bg-card px-3 shadow-xs transition-[border-color,box-shadow] focus-within:border-primary/60 focus-within:ring-[3px] focus-within:ring-primary/20"
          onSubmit={(event) => {
            event.preventDefault();
            const text = input.trim();
            if (!text || locked) return;
            setInput("");
            onSend(text);
          }}
        >
          <input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            disabled={locked}
            placeholder={disabled ? "先在左边选一个工作方式" : "说一句你想怎么改…"}
            aria-label="对 OpenBuddy 说"
            className="h-full min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-muted-foreground/70"
          />
          <button
            type="submit"
            aria-label="发送"
            disabled={locked || input.trim().length === 0}
            className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md bg-primary text-primary-foreground shadow-xs transition hover:brightness-95 disabled:cursor-default disabled:opacity-40"
          >
            <ArrowUp className="size-3.5" strokeWidth={2} />
          </button>
        </form>
      </div>
    </aside>
  );
}
