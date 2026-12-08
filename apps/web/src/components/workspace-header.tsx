"use client";

import Link from "next/link";
import {
  Folder,
  MoreHorizontal,
  ScanSearch,
  Settings,
  Sparkles,
  Star,
  Wand2,
} from "lucide-react";

import type { Workspace } from "@openbuddy/core/client";
import type { WorkspaceLibrary } from "@/lib/instances.server";
import { shortenHome } from "@openbuddy/widgets";
import { Button } from "@openbuddy/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@openbuddy/ui/components/dropdown-menu";

import { ProjectIcon } from "./project-icon";
import { WorkspaceSwitcher, type SwitcherEntry } from "./workspace-switcher";

export function WorkspaceHeader({
  workspace,
  library,
  workingDirectory,
  isHome,
  onToggleHome,
  onOpenDirectory,
  onOpenInspector,
  onOpenPersonalize,
}: {
  workspace: Workspace;
  library: WorkspaceLibrary;
  /** Set when this workbench hands its tasks to a real agent. */
  workingDirectory?: string | null;
  /** Whether this workbench is the one `/` opens by default. */
  isHome?: boolean;
  /** Absent on examples, which nobody's homepage is. */
  onToggleHome?: () => void;
  onOpenDirectory: () => void;
  onOpenInspector: () => void;
  onOpenPersonalize: () => void;
}) {
  const configHref = workspace.id
    ? `/setup?workspace=${encodeURIComponent(workspace.id)}`
    : "/setup";

  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b pr-2.5 pl-3">
      <div className="flex min-w-0 items-center gap-3">
        <WorkspaceSwitcher
          instances={
            // A copy nobody has changed is listed on the home page only; it
            // would push the workbenches people care about out of the menu.
            library.instances
              .filter(
                (instance) =>
                  instance.listed &&
                  !(instance.pristine && instance.source.kind !== "generated"),
              )
              .map((instance) => ({
                id: instance.id,
                title: instance.title,
                home: instance.home,
              }))
          }
          templates={
            library.templates.map((template) => ({
              id: template.id,
              title: template.title,
            })) as SwitcherEntry[]
          }
          currentId={workspace.id}
        />
        <span className="h-4 w-px shrink-0 bg-border" aria-hidden />
        <div className="flex min-w-0 items-center gap-2">
          <ProjectIcon id={workspace.id ?? workspace.title} />
          <h1 className="truncate text-base leading-none font-semibold tracking-[-0.01em]">
            {workspace.title}
          </h1>
          <span className="shrink-0 text-xs text-muted-foreground">
            rev {workspace.revision}
          </span>
          {workingDirectory ? (
            <span
              className="hidden min-w-0 max-w-56 shrink-0 truncate rounded-full border border-border px-2 py-0.5 text-[11px] font-medium leading-4 text-secondary-foreground shadow-xs xl:block"
              title={`任务交给 Claude Code,在这个目录里执行:${workingDirectory}`}
            >
              {shortenHome(workingDirectory)}
            </span>
          ) : null}
        </div>
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-1.5">
        <Button variant="outline" asChild className="gap-1.5">
          <Link href={configHref}>
            <Wand2 />
            配置
          </Link>
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="icon" aria-label="更多">
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={8} className="w-52">
            <DropdownMenuItem asChild>
              <Link href="/examples">示例画廊</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/buddy">
                <Sparkles />
                OpenBuddy 控制台
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/settings">
                <Settings />
                设置
              </Link>
            </DropdownMenuItem>
            {onToggleHome ? (
              <DropdownMenuItem onSelect={onToggleHome}>
                <Star />
                {isHome ? "取消首页" : "设为首页"}
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem onSelect={onOpenDirectory}>
              <Folder />
              工作目录…
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onOpenPersonalize}>
              个性化设置
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onOpenInspector}>
              <ScanSearch />
              内核检查器
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
