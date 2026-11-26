"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";

import { Input } from "@openbuddy/ui/components/input";
import { ScrollArea } from "@openbuddy/ui/components/scroll-area";
import { Textarea } from "@openbuddy/ui/components/textarea";
import { cn } from "@openbuddy/ui/lib/utils";

import type { SlideData, SlideEditorData } from "../data/types";
import type { WidgetViewProps } from "../widget-types";

export interface SlideEditorProps {
  grid?: "smart" | "fixed";
}

/**
 * A slide editor that looks like the thing it edits: a page rail, a real 16:9
 * sheet of paper, and the notes you will actually read out loud underneath.
 * Everything stays local to the widget — no capability, no network.
 */
export function SlideEditorView({
  data,
}: WidgetViewProps<SlideEditorProps, SlideEditorData>) {
  const [slides, setSlides] = useState<SlideData[]>(data.slides);
  const [activeId, setActiveId] = useState<string | null>(
    data.slides[0]?.id ?? null,
  );

  const active = slides.find((slide) => slide.id === activeId) ?? slides[0];
  const activeIndex = active
    ? slides.findIndex((slide) => slide.id === active.id)
    : -1;

  const update = (id: string, patch: Partial<SlideData>) => {
    setSlides((prev) =>
      prev.map((slide) => (slide.id === id ? { ...slide, ...patch } : slide)),
    );
  };

  const add = () => {
    const id = `slide-${Date.now()}`;
    setSlides((prev) => [
      ...prev,
      { id, title: "新一页", bullets: ["要点一", "要点二"], notes: "" },
    ]);
    setActiveId(id);
  };

  const remove = (id: string) => {
    setSlides((prev) => {
      const next = prev.filter((slide) => slide.id !== id);
      if (activeId === id) setActiveId(next[0]?.id ?? null);
      return next;
    });
  };

  const updateBullet = (slide: SlideData, index: number, value: string) => {
    update(slide.id, {
      bullets: slide.bullets.map((bullet, position) =>
        position === index ? value : bullet,
      ),
    });
  };

  return (
    <div className="flex h-full min-h-0">
      {/* Page rail: a number and a shape, as in any slide tool worth using. */}
      <div className="flex w-[116px] shrink-0 flex-col border-r">
        <ScrollArea className="min-h-0 flex-1">
          <div className="space-y-0.5 p-1.5">
            {slides.map((slide, index) => {
              const selected = slide.id === active?.id;
              return (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => setActiveId(slide.id)}
                  className={cn(
                    "group flex w-full cursor-pointer items-center gap-2 rounded-md p-1.5 text-left transition-colors hover:bg-accent",
                    selected && "bg-accent",
                  )}
                >
                  <span
                    className={cn(
                      "w-4 shrink-0 text-xs",
                      selected
                        ? "font-medium text-foreground"
                        : "text-muted-foreground",
                    )}
                  >
                    {index + 1}
                  </span>
                  <span className="relative flex-1">
                    <span
                      className={cn(
                        "block w-full overflow-hidden rounded-[4px] border bg-white transition-[border-color,box-shadow]",
                        selected
                          ? "border-primary/60 shadow-[0_0_0_2px_color-mix(in_oklch,var(--primary)_22%,transparent)]"
                          : "border-border group-hover:border-foreground/25",
                      )}
                    >
                      <span className="flex aspect-video flex-col justify-center gap-[3px] px-2">
                        <span
                          className={cn(
                            "h-[3px] w-3/4 rounded-full",
                            selected ? "bg-foreground/70" : "bg-foreground/30",
                          )}
                        />
                        <span className="h-[2px] w-full rounded-full bg-foreground/12" />
                        <span className="h-[2px] w-5/6 rounded-full bg-foreground/12" />
                        <span className="h-[2px] w-2/3 rounded-full bg-foreground/12" />
                      </span>
                    </span>
                    {selected && slides.length > 1 ? (
                      <span
                        role="button"
                        tabIndex={-1}
                        aria-label="删除这一页"
                        title="删除这一页"
                        onClick={(event) => {
                          event.stopPropagation();
                          remove(slide.id);
                        }}
                        className="absolute top-1 right-1 flex size-4 cursor-pointer items-center justify-center rounded bg-card text-muted-foreground shadow-xs transition-opacity hover:text-destructive"
                      >
                        <Trash2 className="size-2.5" />
                      </span>
                    ) : null}
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={add}
              aria-label="添加一页"
              className="flex h-8 w-full cursor-pointer items-center justify-center rounded-md border border-dashed border-border text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground"
            >
              <Plus className="size-3.5" strokeWidth={1.8} />
            </button>
          </div>
        </ScrollArea>
      </div>

      {/* Desk, sheet, notes */}
      <div className="flex min-w-0 flex-1 flex-col bg-muted/60">
        <div className="flex h-10 shrink-0 items-center justify-between gap-3 px-4">
          <span className="min-w-0 truncate text-xs text-muted-foreground">
            季度汇报-初稿.pptx
            <span className="mx-1.5" aria-hidden>
              ·
            </span>
            本地草稿
          </span>
          <span className="shrink-0 text-xs text-muted-foreground">
            {activeIndex + 1} / {slides.length}
          </span>
        </div>

        <ScrollArea className="min-h-0 flex-1">
          <div className="mx-auto w-full max-w-[46rem] px-6 pb-8">
            {active ? (
              <>
                <div className="sheet fade-in overflow-hidden bg-white" key={active.id}>
                  <div className="flex aspect-[16/9] flex-col p-[7%]">
                    <div className="flex items-baseline justify-between">
                      <span className="text-[10.5px] tracking-[0.28em] text-neutral-500">
                        OPENBUDDY · Q3
                      </span>
                      <span className="text-[10.5px] text-neutral-500">
                        {String(activeIndex + 1).padStart(2, "0")}
                      </span>
                    </div>

                    <Input
                      value={active.title}
                      onChange={(event) =>
                        update(active.id, { title: event.target.value })
                      }
                      aria-label="这一页的标题"
                      className="mt-[4%] h-auto rounded-none border-0 border-b border-transparent bg-transparent px-0 py-1 text-[clamp(15px,1.9vw,23px)] font-semibold tracking-tight text-neutral-900 shadow-none hover:border-transparent focus-visible:border-primary/30 focus-visible:ring-0"
                    />

                    <div className="group mt-[5%] flex min-h-0 flex-1 flex-col gap-[3.5%]">
                      {active.bullets.map((bullet, index) => (
                        <div
                          key={index}
                          className="group/bullet flex items-start gap-2.5"
                        >
                          <span className="mt-[0.5em] size-1 shrink-0 rounded-full bg-primary/55" />
                          <Input
                            value={bullet}
                            onChange={(event) =>
                              updateBullet(active, index, event.target.value)
                            }
                            aria-label={`第 ${index + 1} 条要点`}
                            className="h-auto flex-1 rounded border-0 bg-transparent px-0 py-0 text-[clamp(11px,1.05vw,13px)] leading-[1.65] text-neutral-700 shadow-none hover:border-transparent focus-visible:ring-0"
                          />
                          <button
                            type="button"
                            aria-label="删除这条要点"
                            onClick={() =>
                              update(active.id, {
                                bullets: active.bullets.filter(
                                  (_, position) => position !== index,
                                ),
                              })
                            }
                            className="mt-0.5 cursor-pointer rounded p-0.5 text-neutral-300 opacity-0 transition-opacity hover:text-neutral-600 group-hover/bullet:opacity-100 focus:opacity-100"
                          >
                            <Trash2 className="size-3" />
                          </button>
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={() =>
                          update(active.id, {
                            bullets: [...active.bullets, ""],
                          })
                        }
                        className="flex w-fit cursor-pointer items-center gap-1 text-[11px] text-neutral-500 opacity-0 transition-opacity hover:text-primary focus:opacity-100 group-hover:opacity-100"
                      >
                        <Plus className="size-2.5" strokeWidth={2} />
                        要点
                      </button>
                    </div>
                  </div>
                </div>

                <div className="mt-5 border-t border-border pt-3">
                  <div className="flex items-baseline justify-between">
                    <span className="ob-overline">讲者备注</span>
                    <span className="text-xs text-muted-foreground">
                      只有你能看到
                    </span>
                  </div>
                  <Textarea
                    value={active.notes ?? ""}
                    onChange={(event) =>
                      update(active.id, { notes: event.target.value })
                    }
                    placeholder="这一页要讲什么?两句话就够。"
                    rows={3}
                    aria-label="讲者备注"
                    className="mt-1.5 min-h-16 resize-none rounded-none border-0 bg-transparent px-0 py-1 text-[13px] leading-relaxed text-neutral-700 shadow-none hover:border-transparent focus-visible:ring-0"
                  />
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center justify-center gap-3 py-20 text-center">
                <p className="text-[13px] font-medium">这份幻灯片还没有页</p>
                <button
                  type="button"
                  onClick={add}
                  className="h-8 cursor-pointer rounded-md border border-input bg-card px-3 text-[13px] font-medium shadow-xs transition-colors hover:bg-secondary"
                >
                  添加第一页
                </button>
              </div>
            )}
          </div>
        </ScrollArea>
      </div>
    </div>
  );
}
