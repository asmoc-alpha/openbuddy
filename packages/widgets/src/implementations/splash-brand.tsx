"use client";

import { Sparkles } from "lucide-react";

import type { WidgetViewProps } from "../widget-types";

export interface SplashBrandProps {
  label?: string;
}

export function SplashBrandView({
  props,
}: WidgetViewProps<SplashBrandProps, Record<string, never>>) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-5 bg-card">
      <div className="fade-up flex size-14 items-center justify-center rounded-2xl bg-[linear-gradient(140deg,#7b86e6,#4f5bc7)] text-white shadow-[0_8px_24px_-8px_rgba(79,91,199,0.7),inset_0_1px_0_rgba(255,255,255,0.3)]">
        <Sparkles className="size-7" strokeWidth={1.6} />
      </div>
      <div className="fade-up space-y-1 text-center" style={{ animationDelay: "80ms" }}>
        <p className="text-lg leading-none font-semibold tracking-tight">OpenBuddy</p>
        <p className="text-[13px] text-muted-foreground">
          {props.label ?? "正在准备你的工作台…"}
        </p>
      </div>
      <div className="h-0.5 w-28 overflow-hidden rounded-full bg-secondary">
        <div className="h-full w-1/2 animate-pulse rounded-full bg-primary" />
      </div>
    </div>
  );
}
