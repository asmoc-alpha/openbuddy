"use client";

import Link from "next/link";
import { useState, type KeyboardEvent } from "react";
import {
  ArrowRight,
  ArrowUp,
  Clapperboard,
  FileText,
  GitBranch,
  type LucideIcon,
} from "lucide-react";

import type { BadgeTone } from "@openbuddy/ui/components/badge";
import { Button } from "@openbuddy/ui/components/button";
import { cn } from "@openbuddy/ui/lib/utils";

interface Starter {
  id: string;
  title: string;
  description: string;
  prompt: string;
  icon: LucideIcon;
  tone: BadgeTone;
}

const STARTERS: Starter[] = [
  {
    id: "coding",
    title: "管理代码任务",
    description: "今天和历史任务、执行运行、把未执行任务分给本机 Agent",
    prompt:
      "我是程序员,想管理代码任务:看今天和历史任务,执行中的点开能看到 Claude Code 或 Codex 的工作,未执行的任务可以分配给本机 Agent。",
    icon: GitBranch,
    tone: "accent",
  },
  {
    id: "docs",
    title: "整理文档与 PPT",
    description: "文件库、文档和幻灯片编辑、排版与文案 Agent",
    prompt:
      "我主要整理文档和 PPT:需要文件库、文档/幻灯片编辑,以及一个帮我排版和写文案的 Agent。",
    icon: FileText,
    tone: "warning",
  },
  {
    id: "video",
    title: "剪辑视频",
    description: "素材库、预览、时间轴、剪辑与字幕 Agent",
    prompt:
      "我做视频剪辑:需要素材库、视频预览、时间轴,以及剪辑和字幕 Agent。",
    icon: Clapperboard,
    tone: "violet",
  },
];

/**
 * The threshold of the product: one question, three ways into it, and a place
 * to say it in your own words. No layout to pick, because there is none.
 */
export function SetupEntry({
  onSubmit,
  busy,
}: {
  onSubmit: (description: string) => void;
  busy: boolean;
}) {
  const [input, setInput] = useState("");

  const submit = () => {
    const text = input.trim();
    if (!text || busy) return;
    onSubmit(text);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  };

  return (
    <div className="flex h-full overflow-y-auto">
      <div className="mx-auto flex w-full max-w-[600px] flex-col justify-center gap-7 px-8 py-12">
        <header className="space-y-2 text-center">
          <h1 className="text-2xl font-semibold tracking-[-0.02em]">
            你想用 OpenBuddy 做什么?
          </h1>
          <p className="mx-auto max-w-[480px] text-base leading-relaxed text-muted-foreground">
            选一个工作方式,或者直接描述。OpenBuddy 会从插件里现场搭出一版草稿,
            没有固定布局,之后随时可以改。
          </p>
        </header>

        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          {STARTERS.map((starter) => (
            <button
              key={starter.id}
              type="button"
              disabled={busy}
              onClick={() => onSubmit(starter.prompt)}
              className="group flex w-full cursor-pointer items-center gap-4 border-b border-border px-4 py-3 text-left transition-colors last:border-b-0 hover:bg-accent/70 disabled:cursor-default disabled:opacity-60"
            >
              <span
                data-tone={starter.tone}
                className="tone-tint tone-ink flex size-8 shrink-0 items-center justify-center rounded-lg"
              >
                <starter.icon className="size-4" strokeWidth={1.6} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] leading-5 font-medium text-foreground">
                  {starter.title}
                </span>
                <span className="block truncate text-xs leading-[18px] text-muted-foreground">
                  {starter.description}
                </span>
              </span>
              <ArrowRight
                className="size-4 shrink-0 -translate-x-1 text-muted-foreground opacity-0 transition-[opacity,transform] group-hover:translate-x-0 group-hover:opacity-100"
                strokeWidth={1.6}
              />
            </button>
          ))}
        </div>

        <form
          className="rounded-xl border border-input bg-card p-2 shadow-xs transition-[border-color,box-shadow] focus-within:border-primary/60 focus-within:ring-[3px] focus-within:ring-primary/20"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <textarea
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={onKeyDown}
            rows={2}
            disabled={busy}
            aria-label="描述你的工作方式"
            placeholder="或者用自己的话说:我平时主要做什么…"
            className="w-full resize-none bg-transparent px-2.5 py-1.5 text-sm leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/70 disabled:opacity-60"
          />
          <div className="flex items-center justify-between gap-3 pt-1 pr-1 pl-2.5">
            <span className="text-xs text-muted-foreground">
              Enter 生成 · Shift + Enter 换行
            </span>
            <Button
              type="submit"
              disabled={busy || input.trim().length === 0}
              className="gap-1.5"
            >
              生成工作台
              <ArrowUp className="size-3.5" strokeWidth={2} />
            </Button>
          </div>
        </form>

        <p className="text-center text-xs leading-relaxed text-muted-foreground">
          示例只是工作方式,不是预设布局。生成的插件、分栏、Agent
          都可以继续改;还没实现的插件会标出占位。
        </p>

        <p className={cn("text-center text-xs")}>
          <Link
            href="/w/light-office-v1"
            className="group inline-flex items-center gap-1 font-medium text-secondary-foreground transition-colors hover:text-foreground"
          >
            先看看一个搭好的轻办公工作台
            <ArrowRight
              className="size-3 text-muted-foreground transition-transform group-hover:translate-x-0.5"
              strokeWidth={1.8}
            />
          </Link>
        </p>
      </div>
    </div>
  );
}
