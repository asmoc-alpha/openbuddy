import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { AgentSettingsForm } from "@/components/settings/agent-settings-form";
import { AiSettingsForm } from "@/components/settings/ai-settings-form";
import { BrandMark } from "@/components/brand-mark";
import { getAiSettingsView } from "@/lib/ai/config.server";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "设置 · OpenBuddy",
};

/** 只接受站内白名单,避免被当成开放重定向。 */
const NEXT_PATHS: Record<string, string> = {
  setup: "/setup",
};

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  const initial = getAiSettingsView();
  const nextPath = next ? NEXT_PATHS[next] : undefined;

  return (
    <div className="app-canvas flex min-h-svh flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2.5 border-b bg-card px-4">
        <BrandMark />
        <span className="text-[13px] font-semibold">OpenBuddy</span>
        <span className="text-muted-foreground/50" aria-hidden>
          /
        </span>
        <span className="text-[13px] text-secondary-foreground">
          {nextPath ? "模型设置" : "设置"}
        </span>
        <Link
          href="/setup"
          className="ml-auto flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-secondary-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <ArrowLeft className="size-3" strokeWidth={1.8} />
          回到配置室
        </Link>
      </header>

      <main className="mx-auto w-full max-w-[720px] px-8 py-10">
        <header className="mb-6 space-y-1.5">
          <h1 className="text-xl font-semibold tracking-[-0.01em]">
            {nextPath ? "先配好模型,再搭工作台" : "设置"}
          </h1>
          <p className="text-[13px] leading-relaxed text-muted-foreground">
            {nextPath
              ? "填完点「保存并测试」:连通后自动回到配置室,直接开始生成。"
              : "OpenBuddy 生成工作台时调用这里的模型和凭据。要把任务交给本机的 Claude Code,在下面的「Agent 连接与目录」里开放目录。"}
          </p>
        </header>

        <AiSettingsForm initial={initial} nextPath={nextPath}>
          <AgentSettingsForm />
        </AiSettingsForm>
      </main>
    </div>
  );
}
