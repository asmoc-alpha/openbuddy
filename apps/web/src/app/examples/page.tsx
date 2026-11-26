import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";

import type { ResolvedNode, ResolvedRegions } from "@openbuddy/core";
import { Badge } from "@openbuddy/ui/components/badge";
import { Button } from "@openbuddy/ui/components/button";
import { cn } from "@openbuddy/ui/lib/utils";

import { ProjectIcon } from "@/components/project-icon";
import { getWorkspaceExample, listExamples } from "@/lib/examples.server";
import { getWorkspaceLibrary } from "@/lib/instances.server";

/** A pane in the thumbnail: white if it renders, dashed if it is only held. */
function Node({ node }: { node: ResolvedNode }) {
  if (node.kind === "panel") {
    return (
      <div
        className={cn(
          "h-full min-h-0 w-full rounded-[3px] border",
          node.status === "ready"
            ? "border-border/80 bg-card"
            : "border-dashed border-border bg-muted",
        )}
      />
    );
  }
  if (node.kind === "split") {
    return (
      <div
        className={cn(
          "flex h-full min-h-0 gap-[3px]",
          node.direction === "row" ? "flex-row" : "flex-col",
        )}
      >
        {node.children.map((child, index) => (
          <div
            key={index}
            className="min-h-0 min-w-0"
            style={{ flex: `${node.sizes[index] ?? 100 / node.children.length} 1 0%` }}
          >
            <Node node={child} />
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-[3px] border border-border/80 bg-card">
      <div className="flex h-3.5 shrink-0 items-center gap-1 border-b border-border/60 px-1.5">
        {node.children.slice(0, 4).map((child, index) => (
          <span
            key={child.id}
            className={cn(
              "h-1 rounded-full",
              index === 0 ? "w-4 bg-foreground/45" : "w-3 bg-muted-foreground/25",
            )}
          />
        ))}
      </div>
      <div className="flex-1" />
    </div>
  );
}

/** A rail or a bar: a label and a few lines where its content will be. */
function Strip({ lines, horizontal }: { lines: number; horizontal?: boolean }) {
  return (
    <div
      className={cn(
        "flex gap-1 rounded-[3px] border border-border/80 bg-card",
        horizontal
          ? "h-3.5 shrink-0 items-center px-1.5"
          : "h-full flex-col justify-center px-1.5 py-1",
      )}
    >
      {Array.from({ length: lines }, (_, index) => (
        <span
          key={index}
          className="h-1 rounded-full bg-muted-foreground/25"
          style={{ width: `${[88, 64, 76, 52][index % 4]}%` }}
        />
      ))}
    </div>
  );
}

/**
 * The shape of a workbench, drawn from its own layout tree: so a gallery card
 * shows what opening it will look like, not a picture someone chose.
 */
function LayoutThumb({
  root,
  regions,
}: {
  root: ResolvedNode;
  regions?: ResolvedRegions;
}) {
  const header = regions?.header?.length ?? 0;
  const sidebar = regions?.sidebar?.length ?? 0;

  return (
    <div className="relative flex h-full min-h-0 w-full flex-col gap-[3px] p-2.5">
      {header > 0 ? <Strip horizontal lines={Math.min(header + 1, 3)} /> : null}
      <div className="flex min-h-0 flex-1 gap-[3px]">
        {sidebar > 0 ? (
          <div className="w-1/4 shrink-0">
            <Strip lines={2 + sidebar * 2} />
          </div>
        ) : null}
        <div className="min-h-0 min-w-0 flex-1">
          <Node node={root} />
        </div>
      </div>
      {regions?.overlay?.length ? (
        <div
          aria-hidden
          className="absolute right-4 bottom-4 h-4 w-10 rounded-[3px] border border-border/80 bg-card shadow-sm"
        />
      ) : null}
    </div>
  );
}

export default function ExamplesPage() {
  const examples = listExamples();
  const hasWorkbenches = getWorkspaceLibrary().instances.length > 0;

  return (
    <main className="app-canvas min-h-svh">
      <div className="mx-auto max-w-5xl px-8 py-14">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-semibold tracking-[-0.02em]">
              示例工作台
            </h1>
            <p className="max-w-xl text-[13px] leading-relaxed text-muted-foreground">
              三份工作台用的是同一份 schema,只是数据不同。它们用来看渲染器、校验链和数据驱动的差别;
              你自己的工作台由 OpenBuddy 现场组合,不用从这里选模板。
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {hasWorkbenches ? (
              <Button variant="ghost" asChild className="gap-1.5">
                <Link href="/">
                  <ArrowLeft />
                  我的工作台
                </Link>
              </Button>
            ) : null}
            <Button variant="outline" asChild>
              <Link href="/w/light-office-v1">v1 轻办公工作台</Link>
            </Button>
            <Button asChild className="gap-1.5">
              <Link href="/setup">
                配置我的工作台
                <ArrowRight />
              </Link>
            </Button>
          </div>
        </header>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {examples.map((example) => {
            const resolved = example.ok
              ? getWorkspaceExample(example.id)?.resolved
              : null;
            return (
              <Link
                key={example.id}
                href={example.ok ? `/examples/${example.id}` : "/setup"}
                className="group flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xs transition-[border-color,box-shadow] hover:border-foreground/20 hover:shadow-md"
              >
                <div className="aspect-[16/10] w-full border-b border-border bg-muted/60">
                  {resolved ? (
                    <LayoutThumb root={resolved.root} regions={resolved.regions} />
                  ) : (
                    <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                      数据未通过校验,无法预览
                    </div>
                  )}
                </div>
                <div className="flex flex-col gap-2 p-4">
                  <div className="flex items-center gap-2">
                    <ProjectIcon id={example.id} />
                    <span className="truncate text-[15px] leading-5 font-semibold tracking-[-0.01em]">
                      {example.title}
                    </span>
                    <Badge
                      tone={example.ok ? "success" : "danger"}
                      size="sm"
                      className="ml-auto shrink-0"
                    >
                      {example.ok ? "校验通过" : "校验失败"}
                    </Badge>
                  </div>
                  <p className="line-clamp-2 min-h-10 text-[13px] leading-5 text-muted-foreground">
                    {example.description}
                  </p>
                  <div className="flex items-center gap-1.5 pt-1">
                    {[
                      `v${example.version}`,
                      `rev ${example.revision}`,
                      `${example.widgetCount} 个面板`,
                      `${example.grantCount} 项授权`,
                    ].map((item) => (
                      <Badge key={item} size="sm" className="h-5 font-normal">
                        {item}
                      </Badge>
                    ))}
                    <span className="ml-auto flex items-center gap-0.5 text-xs font-medium text-primary opacity-0 transition-opacity group-hover:opacity-100">
                      打开
                      <ArrowRight className="size-3" strokeWidth={1.8} />
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>

        <footer className="mt-8 text-xs text-muted-foreground">
          示例与生成式工作台共用同一个渲染器、校验链与 revision 存储。
        </footer>
      </div>
    </main>
  );
}
