"use client";

import { useState } from "react";

import { ScrollArea } from "@openbuddy/ui/components/scroll-area";
import { Textarea } from "@openbuddy/ui/components/textarea";

import type { DocumentEditorData } from "../data/types";
import type { WidgetViewProps } from "../widget-types";

export interface DocumentEditorProps {
  mode?: "markdown" | "rich-text";
}

export function DocumentEditorView({
  props,
  data,
}: WidgetViewProps<DocumentEditorProps, DocumentEditorData>) {
  const [content, setContent] = useState(data.content);
  const characters = content.trim().length;
  const readingMinutes = Math.max(1, Math.round(characters / 400));

  return (
    <div className="flex h-full min-h-0 flex-col bg-muted/60">
      <div className="flex h-10 shrink-0 items-center justify-between gap-3 px-4">
        <span className="min-w-0 truncate text-xs text-muted-foreground">
          {data.title}
          <span className="mx-1.5" aria-hidden>
            ·
          </span>
          <span className="font-mono">{props.mode ?? "markdown"}</span>
        </span>
        <span className="shrink-0 text-xs text-muted-foreground">
          {characters} 字 · 约 {readingMinutes} 分钟
        </span>
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <div className="mx-auto w-full max-w-2xl px-6 pb-8">
          <div className="sheet overflow-hidden bg-white py-5">
            <Textarea
              value={content}
              onChange={(event) => setContent(event.target.value)}
              aria-label="文档内容"
              className="min-h-[24rem] resize-none rounded-none border-0 bg-transparent px-8 py-0 text-sm leading-[1.9] text-neutral-800 shadow-none hover:border-transparent focus-visible:ring-0 md:min-h-[28rem]"
            />
          </div>
          <p className="mt-2 px-1 text-xs text-muted-foreground">
            本地草稿 · 只改这一份文档,不会同步到磁盘
          </p>
        </div>
      </ScrollArea>
    </div>
  );
}
