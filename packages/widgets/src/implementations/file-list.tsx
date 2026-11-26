"use client";

import {
  File as FileIcon,
  FileText,
  Film,
  Folder,
  Image as ImageIcon,
  Presentation,
  type LucideIcon,
} from "lucide-react";

import { ScrollArea } from "@openbuddy/ui/components/scroll-area";
import type { BadgeTone } from "@openbuddy/ui/components/badge";
import { cn } from "@openbuddy/ui/lib/utils";

import type { FileEntry, FileKind, FileListData } from "../data/types";
import type { WidgetViewProps } from "../widget-types";
import { Band, EmptyState, Meta } from "../renderer/primitives";

export interface FileListProps {
  source?: string;
  filter?: string[];
  groupBy?: "week" | "none";
  defaultSort?: "recent" | "name";
  card?: "row" | "thumbnail";
}

const kindIcon = {
  pptx: Presentation,
  docx: FileText,
  pdf: FileText,
  video: Film,
  image: ImageIcon,
  other: FileIcon,
} satisfies Record<FileKind, LucideIcon>;

/** The type is a coloured icon: enough to scan by, quiet enough to ignore. */
const kindTone: Record<FileKind, BadgeTone> = {
  pptx: "warning",
  docx: "info",
  pdf: "danger",
  video: "violet",
  image: "accent",
  other: "neutral",
};

type Emit = WidgetViewProps<FileListProps, FileListData>["emit"];

function entityOf(entry: FileEntry) {
  return {
    kind: "file" as const,
    path: entry.path,
    name: entry.name,
    mime: entry.kind,
  };
}

export function FileListView({
  data,
  selection,
  emit,
}: WidgetViewProps<FileListProps, FileListData>) {
  const selectFile = (entry: FileEntry) =>
    emit({ type: "select", payload: { entity: entityOf(entry) } });
  const contextFile = (entry: FileEntry, client: { x: number; y: number }) =>
    emit({ type: "context", payload: { entity: entityOf(entry), client } });

  if (data.empty) {
    return (
      <EmptyState
        icon={Folder}
        title="这里还没有文件"
        description={`把文件放进 ${data.source || "工作台"} 后会自动出现。`}
      />
    );
  }

  // With the source shown on its own band, a lone catch-all group ("all")
  // would only repeat the same count right underneath it.
  const loneGroup = Boolean(data.source) && data.groups.length === 1;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <ScrollArea className="min-h-0 flex-1">
        <div className="w-full min-w-0 pb-1">
          {data.source ? (
            <Band
              icon={
                <Folder
                  className="size-[15px] text-muted-foreground"
                  strokeWidth={1.6}
                  aria-hidden
                />
              }
              label={<span className="font-mono">{data.source}</span>}
              count={data.entries.length}
            />
          ) : null}
          {data.groups.map((group) => (
            <div key={group.key}>
              {group.label && !loneGroup ? (
                <Band label={group.label} count={group.entries.length} />
              ) : null}
              {data.card === "thumbnail" ? (
                <div className="grid grid-cols-2 gap-2 p-2">
                  {group.entries.map((entry) => (
                    <ThumbnailCard
                      key={entry.path}
                      entry={entry}
                      selected={
                        selection?.kind === "file" &&
                        selection.path === entry.path
                      }
                      onSelect={() => selectFile(entry)}
                      onContext={(client) => contextFile(entry, client)}
                    />
                  ))}
                </div>
              ) : (
                group.entries.map((entry) => (
                  <FileRow
                    key={entry.path}
                    entry={entry}
                    selected={
                      selection?.kind === "file" &&
                      selection.path === entry.path
                    }
                    onSelect={() => selectFile(entry)}
                    onContext={(client) => contextFile(entry, client)}
                  />
                ))
              )}
            </div>
          ))}
        </div>
      </ScrollArea>
    </div>
  );
}

function FileRow({
  entry,
  selected,
  onSelect,
  onContext,
}: {
  entry: FileEntry;
  selected: boolean;
  onSelect: () => void;
  onContext: (client: { x: number; y: number }) => void;
}) {
  const Icon = kindIcon[entry.kind];

  return (
    <button
      type="button"
      data-selected={selected}
      onClick={onSelect}
      onContextMenu={(event) => {
        event.preventDefault();
        onContext({ x: event.clientX, y: event.clientY });
      }}
      className="ob-item items-center"
    >
      <span
        data-tone={kindTone[entry.kind]}
        className="tone flex size-5 shrink-0 items-center justify-center"
      >
        <Icon className="size-4" strokeWidth={1.6} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] leading-5 font-medium text-foreground">
          {entry.name}
        </span>
        {entry.meta ? <Meta>{entry.meta}</Meta> : null}
      </span>
      <span className="shrink-0 text-xs text-muted-foreground">
        {entry.displayModified}
      </span>
    </button>
  );
}

function ThumbnailCard({
  entry,
  selected,
  onSelect,
  onContext,
}: {
  entry: FileEntry;
  selected: boolean;
  onSelect: () => void;
  onContext: (client: { x: number; y: number }) => void;
}) {
  const Icon = kindIcon[entry.kind];

  return (
    <button
      type="button"
      data-selected={selected}
      onClick={onSelect}
      onContextMenu={(event) => {
        event.preventDefault();
        onContext({ x: event.clientX, y: event.clientY });
      }}
      className={cn(
        "overflow-hidden rounded-lg border border-border bg-card text-left shadow-xs transition-[border-color,box-shadow] hover:border-foreground/20",
        selected && "border-primary/50 shadow-[inset_0_0_0_1px_var(--primary)]",
      )}
    >
      <span className="flex aspect-video items-center justify-center bg-muted">
        <Icon className="size-5 text-muted-foreground/70" strokeWidth={1.4} />
      </span>
      <span className="block px-2.5 py-2">
        <span className="block truncate text-[13px] leading-5 font-medium">
          {entry.name}
        </span>
        {entry.meta ? <Meta>{entry.meta}</Meta> : null}
      </span>
    </button>
  );
}
