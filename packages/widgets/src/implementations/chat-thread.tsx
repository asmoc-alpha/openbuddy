"use client";

import { ArrowUp, Sparkles } from "lucide-react";

import { ScrollArea } from "@openbuddy/ui/components/scroll-area";

import type { ChatThreadData } from "../data/types";
import type { WidgetViewProps } from "../widget-types";

export interface ChatThreadProps {
  attachTo?: string;
  knowledge?: string[];
}

const suggestions = ["统一配色", "压缩到 10 页", "补讲者备注"];

/**
 * A thread reads as a conversation, not as a pile of bubbles: the assistant
 * speaks from a face and a name, and only what *you* said gets a bubble.
 */
export function ChatThreadView({
  data,
  selection,
  emit,
}: WidgetViewProps<ChatThreadProps, ChatThreadData>) {
  const context = selection?.name ?? selection?.path ?? selection?.id;
  const knowledge = data.knowledge.map((base) => base.name).join(" · ");
  const scope = [data.attachedPanelTitle, knowledge].filter(Boolean);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center gap-2 border-b px-4 py-2 text-xs text-muted-foreground">
        {scope.length > 0 ? (
          <span className="min-w-0 truncate">
            {data.attachedPanelTitle ? (
              <span className="font-medium text-secondary-foreground">
                {data.attachedPanelTitle}
              </span>
            ) : null}
            {data.attachedPanelTitle && knowledge ? (
              <span className="mx-1.5" aria-hidden>
                ·
              </span>
            ) : null}
            {knowledge}
          </span>
        ) : null}
        <span className="ml-auto shrink-0 truncate pl-2">
          {context ?? <span className="text-muted-foreground/70">未选择对象</span>}
        </span>
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-4 px-4 py-4">
          {data.messages.map((message) =>
            message.role === "user" ? (
              <div key={message.id} className="flex flex-col items-end gap-1">
                <div className="max-w-[85%] rounded-lg bg-secondary px-3 py-2 text-[13px] leading-relaxed text-foreground">
                  {message.text}
                </div>
                <span className="text-xs text-muted-foreground">
                  你 · {message.at}
                </span>
              </div>
            ) : (
              <div key={message.id} className="flex gap-2.5">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Sparkles className="size-3.5" />
                </span>
                <div className="min-w-0">
                  <span className="text-xs font-medium text-secondary-foreground">
                    OpenBuddy
                    <span className="ml-1.5 font-normal text-muted-foreground">
                      {message.at}
                    </span>
                  </span>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-foreground">
                    {message.text}
                  </p>
                </div>
              </div>
            ),
          )}
        </div>
      </ScrollArea>

      <div className="shrink-0 space-y-2.5 px-4 pt-1 pb-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {suggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() =>
                emit({
                  type: "command",
                  payload: {
                    command: "suggest",
                    args: { text: suggestion, attachTo: data.attachedPanelTitle },
                  },
                })
              }
              className="cursor-pointer transition-colors hover:text-foreground"
            >
              {suggestion}
            </button>
          ))}
        </div>

        <div className="flex h-10 items-center gap-2 rounded-lg border border-input bg-card px-3 shadow-xs transition-[border-color,box-shadow] focus-within:border-primary/60 focus-within:ring-[3px] focus-within:ring-primary/20">
          <input
            disabled
            placeholder={data.readOnlyNote}
            className="h-full min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-muted-foreground/70"
          />
          <button
            type="button"
            aria-label="发送"
            onClick={() =>
              emit({ type: "command", payload: { command: "send-message" } })
            }
            className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md bg-primary text-primary-foreground shadow-xs transition hover:brightness-95"
          >
            <ArrowUp className="size-3.5" strokeWidth={2} />
          </button>
        </div>
      </div>
    </div>
  );
}
