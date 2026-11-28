"use client";

import Link from "next/link";
import {
  Check,
  ChevronsUpDown,
  Home,
  LayoutGrid,
  Plus,
} from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@openbuddy/ui/components/dropdown-menu";

import { BrandMark } from "./brand-mark";
import { ProjectIcon } from "./project-icon";

export interface SwitcherEntry {
  id: string;
  title: string;
  /** The workbench `/` opens by default, marked in the list. */
  home?: boolean;
}

/** How many of a long list fit in the menu before it points at the home page. */
const SHOWN = 6;

/**
 * The way between workbenches: the ones on this machine, the templates one
 * can be started from, and where a new one is made.
 */
export function WorkspaceSwitcher({
  instances,
  templates,
  currentId,
}: {
  instances: SwitcherEntry[];
  templates: SwitcherEntry[];
  currentId?: string;
}) {
  const overflow = instances.length - SHOWN;
  const shown = instances.slice(0, SHOWN);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex h-8 shrink-0 cursor-pointer items-center gap-2 rounded-md px-1.5 text-[13px] font-semibold transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
        >
          <BrandMark />
          OpenBuddy
          <ChevronsUpDown
            className="size-3.5 text-muted-foreground"
            strokeWidth={2}
            aria-hidden
          />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        sideOffset={8}
        className="max-h-[70vh] w-72 overflow-y-auto p-1.5"
      >
        <DropdownMenuItem asChild>
          <Link
            href="/workspaces"
            className="gap-2.5 px-2 py-1.5 font-medium"
          >
            <Home className="text-muted-foreground" />
            我的工作台
          </Link>
        </DropdownMenuItem>

        {shown.length > 0 ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>我的工作台</DropdownMenuLabel>
            {shown.map((instance) => (
              <DropdownMenuItem key={instance.id} asChild>
                <Link
                  href={`/w/${instance.id}`}
                  className="gap-2.5 px-2 py-1.5"
                >
                  <ProjectIcon id={instance.id} size={17} />
                  <span className="truncate">{instance.title}</span>
                  <span className="ml-auto flex items-center gap-1">
                    {instance.home ? (
                      <Home
                        className="size-3.5 text-muted-foreground"
                        strokeWidth={2}
                        aria-label="默认打开"
                      />
                    ) : null}
                    {instance.id === currentId ? (
                      <Check
                        className="size-4 text-muted-foreground"
                        strokeWidth={2}
                        aria-label="当前"
                      />
                    ) : null}
                  </span>
                </Link>
              </DropdownMenuItem>
            ))}
            {overflow > 0 ? (
              <DropdownMenuItem asChild>
                <Link
                  href="/workspaces"
                  className="gap-2.5 px-2 py-1.5 text-muted-foreground"
                >
                  <span className="flex size-[17px] items-center justify-center" />
                  查看全部 {instances.length} 个
                </Link>
              </DropdownMenuItem>
            ) : null}
          </>
        ) : null}

        {templates.length > 0 ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>模板</DropdownMenuLabel>
            {templates.map((template) => (
              <DropdownMenuItem key={template.id} asChild>
                <Link
                  href={`/w/${template.id}`}
                  className="gap-2.5 px-2 py-1.5"
                >
                  <ProjectIcon id={template.id} size={17} />
                  <span className="truncate">{template.title}</span>
                </Link>
              </DropdownMenuItem>
            ))}
          </>
        ) : null}

        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/setup" className="gap-2.5 px-2 py-1.5">
            <Plus className="text-muted-foreground" />
            配置新工作台
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/examples" className="gap-2.5 px-2 py-1.5">
            <LayoutGrid className="text-muted-foreground" />
            示例画廊
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
