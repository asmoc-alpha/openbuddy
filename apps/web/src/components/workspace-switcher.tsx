"use client";

import Link from "next/link";
import {
  Check,
  ChevronsUpDown,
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

export interface SwitcherExample {
  id: string;
  title: string;
}

export function WorkspaceSwitcher({
  examples,
  currentId,
}: {
  examples: SwitcherExample[];
  currentId?: string;
}) {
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
      <DropdownMenuContent align="start" sideOffset={8} className="w-64 p-1.5">
        <DropdownMenuLabel>示例工作台</DropdownMenuLabel>
        {examples.map((example) => (
          <DropdownMenuItem key={example.id} asChild>
            <Link
              href={`/examples/${example.id}`}
              className="gap-2.5 px-2 py-1.5"
            >
              <ProjectIcon id={example.id} size={17} />
              <span className="truncate">{example.title}</span>
              {example.id === currentId ? (
                <Check
                  className="ml-auto size-4 text-muted-foreground"
                  strokeWidth={2}
                  aria-label="当前"
                />
              ) : null}
            </Link>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/setup" className="gap-2.5 px-2 py-1.5">
            <span className="flex size-[17px] items-center justify-center">
              <Plus className="size-4" />
            </span>
            配置新工作台
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/examples" className="gap-2.5 px-2 py-1.5">
            <span className="flex size-[17px] items-center justify-center">
              <LayoutGrid className="size-4" />
            </span>
            示例画廊
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
