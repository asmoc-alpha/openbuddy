import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { BuddyConsole } from "@/components/buddy/buddy-console";
import { BrandMark } from "@/components/brand-mark";
import { listMemoryNotes } from "@/lib/buddy/memory.server";
import { dataRoot } from "@/lib/templates.server";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "OpenBuddy 控制台",
};

export default function BuddyPage() {
  return (
    <div className="app-canvas flex h-svh flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2.5 border-b bg-card px-4">
        <BrandMark />
        <span className="text-[13px] font-semibold">OpenBuddy</span>
        <span className="text-muted-foreground/50" aria-hidden>
          /
        </span>
        <span className="text-[13px] text-secondary-foreground">控制台</span>
        <Link
          href="/workspaces"
          className="ml-auto flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-secondary-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <ArrowLeft className="size-3" strokeWidth={1.8} />
          我的工作台
        </Link>
      </header>
      <BuddyConsole initialNotes={listMemoryNotes(dataRoot())} />
    </div>
  );
}
