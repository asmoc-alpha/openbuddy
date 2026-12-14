"use client";

import { useCallback, useState } from "react";
import { MoreHorizontal, Plus, Puzzle, Sparkles } from "lucide-react";

import type {
  ComposeOperation,
  EntityRef,
  ResolvedNode,
  ResolvedPanel,
  Workspace,
  WorkspaceEvent,
} from "@openbuddy/core/client";
import { Badge } from "@openbuddy/ui/components/badge";
import { Button } from "@openbuddy/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { ScrollArea } from "@openbuddy/ui/components/scroll-area";
import { Textarea } from "@openbuddy/ui/components/textarea";
import {
  EventBusProvider,
  WorkspaceRenderer,
  useWorkspaceEvent,
  type WorkspaceRuntime,
} from "@openbuddy/widgets";

import type { SetupCatalogPlugin, SetupWarning } from "@/lib/setup-api.client";

import type { GeneratedWidgetSpec } from "@openbuddy/core/client";
import { GeneratedSpecsProvider } from "@openbuddy/widgets";

import { GenerateWidgetDialog } from "./generate-widget-dialog";
import type { DraftActionResult } from "./use-setup-draft";

export function SetupCanvas({
  workspace,
  root,
  runtime,
  selection,
  onSelect,
  catalog,
  busy,
  warnings,
  onCompose,
  generatedSpecs = [],
  aiConfigured = true,
}: {
  workspace: Workspace;
  root: ResolvedNode;
  runtime: WorkspaceRuntime;
  selection: EntityRef | null;
  onSelect: (entity: EntityRef) => void;
  catalog: SetupCatalogPlugin[];
  busy: boolean;
  warnings: SetupWarning[];
  onCompose: (operation: ComposeOperation) => Promise<DraftActionResult>;
  /** Agent-installed widget specs, renderable in the preview. */
  generatedSpecs?: GeneratedWidgetSpec[];
  aiConfigured?: boolean;
}) {
  const [picker, setPicker] = useState<
    { mode: "add" } | { mode: "replace"; panel: ResolvedPanel } | null
  >(null);
  const [configPanel, setConfigPanel] = useState<ResolvedPanel | null>(null);
  const [dragging, setDragging] = useState(false);

  const panelActions = (panel: ResolvedPanel) => (
    <PanelMenu
      disabled={busy}
      onConfigure={() => setConfigPanel(panel)}
      onReplace={() => setPicker({ mode: "replace", panel })}
      onRemove={() =>
        void onCompose({ type: "remove", panelId: panel.id })
      }
    />
  );

  const uniqueWarnings = [
    ...new Set(warnings.map((warning) => withPluginNames(warning.message, catalog))),
  ];

  const resize = async (path: string, sizes: number[]) => {
    const result = await onCompose({ type: "resize", path, sizes });
    return result.ok;
  };

  return (
    <section data-editing className="flex h-full min-h-0 flex-col">
      <div className="flex h-11 shrink-0 items-center justify-between gap-3 border-b pr-3 pl-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => setPicker({ mode: "add" })}
          >
            <Plus />
            添加面板
          </Button>
          <span className="truncate text-xs text-muted-foreground">
            {busy
              ? "草稿 · 未启用"
              : dragging
                ? "拖到左右缘并排、上下缘叠放(上半/下半),拖到中间放进同一组标签"
                : "草稿 · 未启用。拖动面板标题可以换位置,拖动分隔线可以调宽窄;标题栏右侧的「…」可以配置、更换或移除。"}
          </span>
        </div>
        {busy ? (
          <Badge tone="progress" dot className="shrink-0">
            更新中
          </Badge>
        ) : null}
      </div>

      {uniqueWarnings.length > 0 ? (
        <div className="border-b bg-[color-mix(in_oklch,var(--urgent)_9%,var(--card))] px-4 py-1.5 text-xs text-urgent-ink">
          {uniqueWarnings.slice(0, 3).join(" · ")}
          {uniqueWarnings.length > 3
            ? ` · 另有 ${uniqueWarnings.length - 3} 条`
            : ""}
        </div>
      ) : null}

      <div className="relative min-h-0 flex-1">
        <GeneratedSpecsProvider specs={generatedSpecs}>
        <EventBusProvider>
          <PreviewBridge runtime={runtime} onSelect={onSelect} />
          <WorkspaceRenderer
            workspace={workspace}
            root={root}
            selection={selection}
            runtime={runtime}
            panelActions={panelActions}
            onResize={resize}
            onArrange={(input) => void onCompose({ type: "arrange", ...input })}
            onDraggingChange={setDragging}
          />
        </EventBusProvider>
        </GeneratedSpecsProvider>
        {busy ? (
          <div className="pointer-events-none absolute inset-0 z-20 bg-card/60" />
        ) : null}
      </div>

      <PluginPickerDialog
        open={picker !== null}
        mode={picker?.mode ?? "add"}
        targetPanelId={
          picker?.mode === "replace" ? picker.panel.id : undefined
        }
        catalog={catalog}
        busy={busy}
        aiConfigured={aiConfigured}
        onOpenChange={(open) => {
          if (!open) setPicker(null);
        }}
        onChoose={async (plugin) => {
          const operation: ComposeOperation =
            picker?.mode === "replace"
              ? {
                  type: "replace",
                  panelId: picker.panel.id,
                  plugin,
                }
              : { type: "add", plugin };
          const result = await onCompose(operation);
          if (result.ok) setPicker(null);
          return result;
        }}
      />

      {configPanel ? (
        <PanelConfigDialog
          key={configPanel.id}
          panel={configPanel}
          busy={busy}
          onClose={() => setConfigPanel(null)}
          onSave={async (props) => {
            const result = await onCompose({
              type: "configure",
              panelId: configPanel.id,
              props,
            });
            if (result.ok) setConfigPanel(null);
            return result;
          }}
        />
      ) : null}
    </section>
  );
}

function PanelMenu({
  disabled,
  onConfigure,
  onReplace,
  onRemove,
}: {
  disabled: boolean;
  onConfigure: () => void;
  onReplace: () => void;
  onRemove: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          size="icon-sm"
          variant="ghost"
          className="text-muted-foreground"
          disabled={disabled}
          aria-label="面板操作"
        >
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={onConfigure}>配置</DropdownMenuItem>
        <DropdownMenuItem onSelect={onReplace}>更换插件</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={onRemove}>
          移除
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function PluginPickerDialog({
  open,
  mode,
  targetPanelId,
  catalog,
  busy,
  aiConfigured,
  onOpenChange,
  onChoose,
}: {
  open: boolean;
  mode: "add" | "replace";
  targetPanelId?: string;
  catalog: SetupCatalogPlugin[];
  busy: boolean;
  aiConfigured?: boolean;
  onOpenChange: (open: boolean) => void;
  onChoose: (plugin: string) => Promise<DraftActionResult>;
}) {
  const [picking, setPicking] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const implemented = catalog.filter((plugin) => plugin.implemented);
  const stubs = catalog.filter((plugin) => !plugin.implemented);

  const choose = async (plugin: string) => {
    setPicking(plugin);
    setError(null);
    const result = await onChoose(plugin);
    if (!result.ok) setError(result.message ?? "添加失败");
    setPicking(null);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[82vh] sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {mode === "add" ? "添加面板" : "更换插件"}
          </DialogTitle>
          <DialogDescription>
            {targetPanelId
              ? `替换面板 ${targetPanelId};props 会重置为默认值。`
              : "从平台插件目录里选一个。未实现插件会显示占位。"}
          </DialogDescription>
        </DialogHeader>

        {error ? (
          <p className="rounded-md bg-destructive/8 px-3 py-2 text-[13px] text-destructive">
            {error}
          </p>
        ) : null}

        <ScrollArea className="max-h-[58vh]">
          <div className="space-y-4 pr-3">
            <PluginGroup
              label="已实现"
              plugins={implemented}
              busy={busy || picking !== null}
              picking={picking}
              onChoose={choose}
            />
            {stubs.length > 0 ? (
              <PluginGroup
                label="尚未实现 · 放进去会先占位"
                plugins={stubs}
                busy={busy || picking !== null}
                picking={picking}
                onChoose={choose}
              />
            ) : null}
          </div>
        </ScrollArea>

        <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
          <span className="text-xs text-muted-foreground">
            没有合适的?描述一句话,让 AI 长一个出来。
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={busy || picking !== null}
            onClick={() => setGenerating(true)}
          >
            <Sparkles />
            AI 生成面板
          </Button>
        </div>

        <GenerateWidgetDialog
          open={generating}
          aiConfigured={aiConfigured ?? true}
          busy={busy}
          onOpenChange={setGenerating}
          onInstalled={async (specId) => {
            // The spec is in the vocabulary now; add its panel the same way
            // a picked plugin would be added.
            onOpenChange(false);
            await choose(specId);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

/** Server messages name plugins by id; people know them by name. */
function withPluginNames(message: string, catalog: SetupCatalogPlugin[]): string {
  let text = message;
  // Longest first, so a short id never rewrites part of a longer one.
  const named = [...catalog].sort((left, right) => right.id.length - left.id.length);
  for (const plugin of named) {
    if (!plugin.displayName || plugin.displayName === plugin.id || !text.includes(plugin.id)) {
      continue;
    }
    text = text.split(plugin.id).join(`${plugin.displayName}(${plugin.id})`);
  }
  return text;
}

const CATEGORY_LABEL: Record<string, string> = {
  content: "主区",
  side: "侧栏",
  overlay: "浮层",
};

function PluginGroup({
  label,
  plugins,
  busy,
  picking,
  onChoose,
}: {
  label: string;
  plugins: SetupCatalogPlugin[];
  busy: boolean;
  picking: string | null;
  onChoose: (plugin: string) => void;
}) {
  if (plugins.length === 0) return null;
  return (
    <div>
      <div className="ob-overline mb-1.5 px-1">{label}</div>
      <div className="overflow-hidden rounded-lg border border-border">
        {plugins.map((plugin) => (
          <button
            key={plugin.id}
            type="button"
            disabled={busy}
            onClick={() => onChoose(plugin.id)}
            className="ob-item items-center"
          >
            <span className="flex size-7 shrink-0 items-center justify-center rounded-md border border-border text-muted-foreground">
              <Puzzle className="size-3.5" strokeWidth={1.6} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2">
                <span className="truncate text-[13px] leading-5 font-medium text-foreground">
                  {plugin.displayName ?? plugin.id}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {CATEGORY_LABEL[plugin.category] ?? plugin.category}
                </span>
              </span>
              <span className="block truncate font-mono text-xs leading-5 text-muted-foreground">
                {plugin.id}
              </span>
              <span className="block truncate text-xs leading-5 text-muted-foreground">
                {plugin.description || plugin.dataDeps.join(" · ")}
              </span>
            </span>
            {picking === plugin.id ? (
              <span className="shrink-0 text-xs text-muted-foreground">
                添加中…
              </span>
            ) : (
              <Plus
                className="size-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground"
                strokeWidth={1.8}
              />
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

function PanelConfigDialog({
  panel,
  busy,
  onClose,
  onSave,
}: {
  panel: ResolvedPanel;
  busy: boolean;
  onClose: () => void;
  onSave: (props: Record<string, unknown>) => Promise<DraftActionResult>;
}) {
  const [text, setText] = useState(
    JSON.stringify(panel.props ?? {}, null, 2),
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    let props: unknown;
    try {
      props = JSON.parse(text);
    } catch {
      setError("props 必须是合法 JSON");
      return;
    }
    if (typeof props !== "object" || props === null || Array.isArray(props)) {
      setError("props 必须是 JSON 对象");
      return;
    }
    setSaving(true);
    setError(null);
    const result = await onSave(props as Record<string, unknown>);
    if (!result.ok) setError(result.message ?? "保存失败");
    setSaving(false);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>配置面板</DialogTitle>
          <DialogDescription>
            <span className="font-mono">{panel.widget}</span> 的 props;
            会按该插件的 schema 校验。
          </DialogDescription>
        </DialogHeader>
        {error ? (
          <p className="rounded-md bg-destructive/8 px-3 py-2 text-[13px] text-destructive">
            {error}
          </p>
        ) : null}
        <Textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={10}
          className="font-mono text-xs"
          disabled={busy || saving}
        />
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            取消
          </Button>
          <Button
            size="sm"
            disabled={busy || saving}
            onClick={() => void save()}
          >
            {saving ? "保存中…" : "保存"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PreviewBridge({
  runtime,
  onSelect,
}: {
  runtime: WorkspaceRuntime;
  onSelect: (entity: EntityRef) => void;
}) {
  useWorkspaceEvent(
    "select",
    useCallback(
      (event: Extract<WorkspaceEvent, { type: "select" }>) => {
        onSelect(event.payload.entity);
        if (event.payload.entity.kind === "task" && event.payload.entity.id) {
          runtime.selectTask(event.payload.entity.id);
        }
      },
      [onSelect, runtime],
    ),
  );
  useWorkspaceEvent(
    "command",
    useCallback(
      (event: Extract<WorkspaceEvent, { type: "command" }>) => {
        if (event.payload.command !== "task.approve") return;
        const args = event.payload.args as
          | { taskId?: unknown; decision?: unknown }
          | undefined;
        if (typeof args?.taskId !== "string") return;
        const decision =
          args.decision === "request-change" ? "request-change" : "approve";
        void runtime.approveTask(args.taskId, decision).catch(() => undefined);
      },
      [runtime],
    ),
  );
  return null;
}
