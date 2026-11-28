"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Home,
  LayoutGrid,
  MoreHorizontal,
  Pencil,
  Plus,
  Star,
  Trash2,
  Wand2,
} from "lucide-react";

import type {
  InstanceSummary,
  InstanceSource,
  TemplateSummary,
  WorkspaceLibrary,
} from "@/lib/instances.server";
import { deleteWorkspace, renameWorkspace, setWorkspaceHome } from "@/lib/workspace-api.client";
import { Badge } from "@openbuddy/ui/components/badge";
import { Button } from "@openbuddy/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@openbuddy/ui/components/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@openbuddy/ui/components/dropdown-menu";
import { Input } from "@openbuddy/ui/components/input";

import { BrandMark } from "@/components/brand-mark";
import { ProjectIcon } from "@/components/project-icon";

function sourceLabel(source: InstanceSource): string {
  switch (source.kind) {
    case "generated":
      return "由对话生成";
    case "example":
      return `示例「${source.name}」的个人版本`;
    case "template":
      return `来自模板「${source.name}」`;
  }
}

/** `11月25日 22:52` in the reader's own clock. */
function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getMonth() + 1}月${date.getDate()}日 ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function describe(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

const CARD = "overflow-hidden rounded-xl border border-border bg-card shadow-xs";

export function WorkspaceHome({ library }: { library: WorkspaceLibrary }) {
  const router = useRouter();
  const [instances, setInstances] = useState(library.instances);
  const [templates, setTemplates] = useState(library.templates);
  const [toDelete, setToDelete] = useState<InstanceSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  // A refresh brings the lists as they are on disk. Take them over as the
  // prop arrives rather than in an effect, so nothing renders twice.
  const [taken, setTaken] = useState(library);
  if (library !== taken) {
    setTaken(library);
    setInstances(library.instances);
    setTemplates(library.templates);
  }

  // A copy nobody has changed is neither here nor there: keep it out of the
  // way below, where it can still be found and cleared up. One that sits
  // under its template's own id is not repeated at all.
  const isSpareCopy = (instance: InstanceSummary) =>
    instance.listed && instance.pristine && instance.source.kind !== "generated";
  const mine = instances.filter((i) => i.listed && !isSpareCopy(i));
  const spares = instances.filter(isSpareCopy);
  const shownTemplates = templates.filter(
    (template) => !mine.some((instance) => instance.id === template.id),
  );

  const rename = async (instance: InstanceSummary, title: string) => {
    try {
      const snapshot = await renameWorkspace(instance.id, title);
      setInstances((prev) =>
        prev.map((item) =>
          item.id === instance.id
            ? {
                ...item,
                title: snapshot.workspace.title,
                revision: snapshot.revision,
                updatedAt: snapshot.workspace.updatedAt ?? item.updatedAt,
                pristine: false,
                listed: true,
              }
            : item,
        ),
      );
      setError(null);
      router.refresh();
    } catch (cause) {
      setError(`「${instance.title}」没能改名:${describe(cause)}`);
    }
  };

  const remove = async (instance: InstanceSummary) => {
    try {
      await deleteWorkspace(instance.id);
      setInstances((prev) => prev.filter((item) => item.id !== instance.id));
      setToDelete(null);
      setError(null);
      router.refresh();
    } catch (cause) {
      setError(`「${instance.title}」没能删除:${describe(cause)}`);
    }
  };

  /** At most one workbench is home: setting it here takes it from the others. */
  const setHome = async (instance: InstanceSummary, home: boolean) => {
    try {
      await setWorkspaceHome(instance.id, home);
      setInstances((prev) =>
        prev.map((item) =>
          home
            ? { ...item, home: item.id === instance.id }
            : item.id === instance.id
              ? { ...item, home: false }
              : item,
        ),
      );
      setError(null);
      router.refresh();
    } catch (cause) {
      setError(`「${instance.title}」没能设为首页:${describe(cause)}`);
    }
  };

  return (
    <div className="app-canvas flex min-h-svh flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2.5 border-b bg-card px-4">
        <BrandMark />
        <span className="text-[13px] font-semibold">OpenBuddy</span>
        <span className="text-muted-foreground/50" aria-hidden>
          /
        </span>
        <span className="text-[13px] text-secondary-foreground">
          我的工作台
        </span>
        <div className="ml-auto flex items-center gap-1.5">
          <Button variant="ghost" size="sm" asChild className="gap-1.5">
            <Link href="/examples">
              <LayoutGrid />
              示例画廊
            </Link>
          </Button>
          <Button size="sm" asChild className="gap-1.5">
            <Link href="/setup">
              <Plus />
              配置新工作台
            </Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl px-8 py-10">
        <header className="mb-6 space-y-1">
          <h1 className="text-2xl font-semibold tracking-[-0.02em]">
            我的工作台
          </h1>
          <p className="text-[13px] text-muted-foreground">
            你生成和改动过的工作台都在这里。
          </p>
        </header>

        {error ? (
          <p className="mb-4 rounded-md bg-destructive/8 px-3 py-2 text-[13px] text-destructive">
            {error}
          </p>
        ) : null}

        <section>
          <div className="ob-overline mb-2 px-1">
            我的工作台 · {mine.length}
          </div>
          <div className={CARD}>
            {mine.map((instance) => (
              <InstanceRow
                key={instance.id}
                instance={instance}
                onRename={(title) => void rename(instance, title)}
                onSetHome={(home) => void setHome(instance, home)}
                onDelete={() => setToDelete(instance)}
              />
            ))}
          </div>
        </section>

        {shownTemplates.length > 0 ? (
          <section className="mt-8">
            <div className="ob-overline mb-2 px-1">
              模板 · {shownTemplates.length}
            </div>
            <div className={CARD}>
              {shownTemplates.map((template) => (
                <TemplateRow key={template.id} template={template} />
              ))}
            </div>
          </section>
        ) : null}

        {spares.length > 0 ? (
          <details className="mt-8">
            <summary className="ob-overline cursor-pointer select-none px-1 text-secondary-foreground transition-colors hover:text-foreground">
              未改动过的副本 · {spares.length}
            </summary>
            <div className={`${CARD} mt-2`}>
              {spares.map((instance) => (
                <InstanceRow
                  key={instance.id}
                  instance={instance}
                  onRename={(title) => void rename(instance, title)}
                  onSetHome={(home) => void setHome(instance, home)}
                  onDelete={() => setToDelete(instance)}
                />
              ))}
            </div>
          </details>
        ) : null}
      </main>

      <Dialog
        open={toDelete !== null}
        onOpenChange={(open) => {
          if (!open) setToDelete(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>删除「{toDelete?.title}」?</DialogTitle>
            <DialogDescription>
              它的文件会移到数据目录下的 trash 文件夹,历史版本一起移走,不会直接抹掉。
              {toDelete && toDelete.source.kind !== "generated"
                ? "模板或示例本身不受影响,随时可以重新打开。"
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setToDelete(null)}>
              取消
            </Button>
            <Button
              variant="destructive"
              onClick={() => toDelete && void remove(toDelete)}
            >
              删除
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

const ROW =
  "group flex items-center gap-3 border-b border-border px-4 py-3 transition-colors last:border-b-0 hover:bg-accent/60";

function InstanceRow({
  instance,
  onRename,
  onSetHome,
  onDelete,
}: {
  instance: InstanceSummary;
  onRename: (title: string) => void;
  onSetHome: (home: boolean) => void;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(instance.title);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const title = draft.trim();
    setEditing(false);
    if (!title || title === instance.title) return;
    onRename(title);
  };

  return (
    <div className={ROW}>
      <ProjectIcon id={instance.id} size={22} />
      <div className="min-w-0 flex-1">
        {editing ? (
          <form onSubmit={submit}>
            <Input
              autoFocus
              value={draft}
              maxLength={80}
              aria-label="新的工作台名称"
              onChange={(event) => setDraft(event.target.value)}
              onBlur={() => setEditing(false)}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.preventDefault();
                  setEditing(false);
                }
              }}
              onFocus={(event) => event.target.select()}
              className="h-7 max-w-sm text-[13px]"
            />
          </form>
        ) : (
          <Link
            href={`/w/${instance.id}`}
            className="block truncate text-[15px] leading-5 font-semibold tracking-[-0.01em] text-foreground underline-offset-4 hover:underline"
          >
            {instance.title}
          </Link>
        )}
        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
          {instance.home ? (
            <Badge tone="accent" appearance="tinted" size="sm">
              首页
            </Badge>
          ) : null}
          {instance.damaged ? (
            <Badge tone="danger" appearance="tinted" size="sm">
              需要修复
            </Badge>
          ) : null}
          <span className="truncate">{sourceLabel(instance.source)}</span>
          {instance.revision !== null ? <span aria-hidden>·</span> : null}
          {instance.revision !== null ? (
            <span>第 {instance.revision} 版</span>
          ) : null}
          {instance.updatedAt ? (
            <>
              <span aria-hidden>·</span>
              <span>{formatWhen(instance.updatedAt)}</span>
            </>
          ) : null}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-0.5">
        <Button variant="ghost" size="sm" asChild className="gap-1.5">
          <Link href={`/setup?workspace=${encodeURIComponent(instance.id)}`}>
            <Wand2 />
            配置
          </Link>
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`「${instance.title}」的更多操作`}
              className="text-muted-foreground"
            >
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={6} className="w-44">
            <DropdownMenuItem asChild>
              <Link href={`/w/${instance.id}`}>
                <Home />
                打开
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => {
                setDraft(instance.title);
                setEditing(true);
              }}
            >
              <Pencil />
              重命名
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onSetHome(!instance.home)}>
              <Star />
              {instance.home ? "取消首页" : "设为首页"}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onDelete}>
              <Trash2 />
              删除
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

function TemplateRow({ template }: { template: TemplateSummary }) {
  return (
    <div className={ROW}>
      <ProjectIcon id={template.id} size={22} />
      <div className="min-w-0 flex-1">
        <Link
          href={`/w/${template.id}`}
          className="block truncate text-[15px] leading-5 font-semibold tracking-[-0.01em] text-foreground underline-offset-4 hover:underline"
        >
          {template.title}
        </Link>
        {template.description ? (
          <p className="mt-0.5 line-clamp-1 text-xs leading-5 text-muted-foreground">
            {template.description}
          </p>
        ) : null}
      </div>
      <Button variant="ghost" size="sm" asChild className="gap-1.5">
        <Link href={`/w/${template.id}`}>
          <Home />
          打开
        </Link>
      </Button>
    </div>
  );
}
