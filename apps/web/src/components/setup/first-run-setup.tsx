import Link from "next/link";
import {
  ArrowRight,
  Check,
  CircleCheck,
  KeyRound,
  Layers,
  Plug,
  type LucideIcon,
} from "lucide-react";

import { Button } from "@openbuddy/ui/components/button";

import { BrandMark } from "@/components/brand-mark";

const STEPS: { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: Plug,
    title: "确认模型",
    body: "默认 claude-opus-5,换模型只改这一处。",
  },
  {
    icon: KeyRound,
    title: "填 API Key",
    body: "只存在本地配置文件,页面只回显末四位。",
  },
  {
    icon: CircleCheck,
    title: "保存并测试",
    body: "当场发一个最小请求,通不通立刻知道。",
  },
];

/**
 * 首次运行(没有任何可用凭据)时的落地页。
 * 服务端渲染、无客户端状态:目的只是把"先配模型"讲清楚,
 * 不让人先点一次生成、等一次失败。
 */
export function FirstRunSetup({
  model,
  configPath,
}: {
  model: string;
  configPath: string;
}) {
  return (
    <div className="app-canvas flex min-h-svh flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2.5 px-4">
        <BrandMark />
        <span className="text-[13px] font-semibold">OpenBuddy</span>
        <span className="rounded-full border border-border px-2 py-0.5 text-[11px] font-medium leading-4 text-muted-foreground shadow-xs">
          首次运行
        </span>
      </header>

      <main className="mx-auto flex w-full max-w-[560px] flex-1 flex-col justify-center gap-7 px-8 py-10">
        <header className="space-y-3 text-center">
          <BrandMark className="mx-auto size-12 rounded-2xl [&_svg]:size-6" />
          <h1 className="text-2xl font-semibold tracking-[-0.02em]">
            先接上模型,再搭工作台
          </h1>
          <p className="mx-auto max-w-[440px] text-base leading-relaxed text-muted-foreground">
            OpenBuddy 用模型现场搭出你的工作台,布局、面板、Agent 都由它组合。
            所以第一次要先配一次模型:填完保存即可,之后打开就能直接用。
          </p>
        </header>

        <ol className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          {STEPS.map((step, index) => (
            <li
              key={step.title}
              className="flex items-center gap-4 border-b border-border px-4 py-3 last:border-b-0"
            >
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground">
                {index + 1}
              </span>
              <step.icon
                className="size-4 shrink-0 text-muted-foreground"
                strokeWidth={1.6}
              />
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] leading-5 font-medium text-foreground">
                  {step.title}
                </span>
                <span className="block text-xs leading-[18px] text-muted-foreground">
                  {step.body}
                </span>
              </span>
            </li>
          ))}
        </ol>

        <dl className="divide-y divide-border rounded-xl border border-border bg-card shadow-xs">
          <div className="grid grid-cols-[6rem_1fr] items-baseline gap-3 px-4 py-2.5">
            <dt className="text-xs text-muted-foreground">当前模型</dt>
            <dd className="min-w-0 truncate text-[13px] text-foreground">
              <span className="font-mono">{model}</span>
              <span className="ml-2 text-xs text-muted-foreground">默认值</span>
            </dd>
          </div>
          <div className="grid grid-cols-[6rem_1fr] items-baseline gap-3 px-4 py-2.5">
            <dt className="text-xs text-muted-foreground">配置文件</dt>
            <dd className="min-w-0 text-[13px] leading-5 text-foreground">
              <span className="block break-all font-mono">{configPath}</span>
              <span className="block text-xs text-muted-foreground">
                保存时自动创建,权限 600
              </span>
            </dd>
          </div>
          <div className="flex items-start gap-2 px-4 py-2.5 text-xs leading-relaxed text-muted-foreground">
            <Check
              className="mt-0.5 size-3.5 shrink-0 text-calm-ink"
              strokeWidth={2}
            />
            Key 只写在本机,不进仓库,也不会出现在任何页面里。
          </div>
        </dl>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button size="lg" asChild className="gap-1.5">
            <Link href="/settings?next=setup">
              配置模型
              <ArrowRight />
            </Link>
          </Button>
          <Button size="lg" variant="outline" asChild className="gap-1.5">
            <Link href="/examples">
              <Layers />
              先看看做出来的样子
            </Link>
          </Button>
        </div>

        <p className="text-center text-xs leading-relaxed text-muted-foreground">
          也可以不用设置页:写 <span className="font-mono text-secondary-foreground">.openbuddy/config.json</span>
          ,或设置环境变量{" "}
          <span className="font-mono text-secondary-foreground">ANTHROPIC_API_KEY</span> /{" "}
          <span className="font-mono text-secondary-foreground">OPENBUDDY_MODEL</span>
          。优先级:配置文件 &gt; 环境变量 &gt; 默认值。
        </p>
      </main>
    </div>
  );
}
