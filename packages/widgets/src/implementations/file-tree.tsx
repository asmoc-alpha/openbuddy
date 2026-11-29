"use client";

import { useState } from "react";
import { ChevronRight, File, FolderClosed } from "lucide-react";

import { cn } from "@openbuddy/ui/lib/utils";

import type { FileTreeData, FileTreeNode } from "../data/types";
import type { WidgetViewProps } from "../widget-types";

function titleOf(node: FileTreeNode): string {
  if (node.kind === "dir") return node.name;
  return node.meta ? `${node.name} · ${node.meta}` : node.name;
}

/**
 * The file library as directories that open. One level starts open; deeper
 * ones open on click, and the count beside a directory is its own subtree.
 */
export function FileTreeView({
  data,
  emit,
}: WidgetViewProps<Record<string, unknown>, FileTreeData>) {
  const [expanded, setExpanded] = useState<Set<string>>(
    () => new Set(data.nodes.filter((node) => node.kind === "dir").map((node) => node.path)),
  );

  const toggle = (path: string) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  if (data.empty) {
    return (
      <p className="px-4 py-3 text-[13px] text-muted-foreground">
        {data.root ? `「${data.root}」下没有文件。` : "文件库是空的。"}
      </p>
    );
  }

  const render = (nodes: FileTreeNode[], depth: number): React.ReactNode =>
    nodes.map((node) => {
      const open = expanded.has(node.path);
      return (
        <div key={node.path}>
          <button
            type="button"
            className="ob-item w-full cursor-pointer text-left"
            style={{ paddingLeft: `${12 + depth * 14}px` }}
            aria-expanded={node.kind === "dir" ? open : undefined}
            onClick={() => {
              if (node.kind === "dir") toggle(node.path);
              else
                emit({
                  type: "select",
                  payload: {
                    entity: {
                      kind: "file",
                      path: node.path,
                      name: node.name,
                    },
                  },
                });
            }}
          >
            <span className="flex min-w-0 flex-1 items-center gap-1.5">
              {node.kind === "dir" ? (
                <>
                  <ChevronRight
                    className={cn(
                      "size-3 shrink-0 text-muted-foreground transition-transform",
                      open && "rotate-90",
                    )}
                    strokeWidth={2}
                  />
                  <FolderClosed className="size-3.5 shrink-0 text-muted-foreground" strokeWidth={1.6} />
                </>
              ) : (
                <>
                  <span className="size-3 shrink-0" />
                  <File className="size-3.5 shrink-0 text-muted-foreground" strokeWidth={1.6} />
                </>
              )}
              <span className="truncate text-[13px]">{titleOf(node)}</span>
            </span>
          </button>
          {node.kind === "dir" && open && node.children
            ? render(node.children, depth + 1)
            : null}
        </div>
      );
    });

  return (
    <div className="h-full overflow-y-auto py-1.5" data-workspace-file-tree>
      {render(data.nodes, 0)}
    </div>
  );
}
