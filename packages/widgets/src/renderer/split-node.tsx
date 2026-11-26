"use client";

import { Fragment, useRef, useState, type ReactNode } from "react";

import type { ResolvedNode, ResolvedSplit } from "@openbuddy/core/client";
import { MIN_SPLIT_SHARE } from "@openbuddy/core/client";
import { cn } from "@openbuddy/ui/lib/utils";

/**
 * How wide the grab area of a divider is. The grid reserves exactly this much
 * between two panes, so the divider is where the pointer can land.
 */
export const SPLIT_HANDLE = 7;

const KEY_STEP = 3;

export interface SplitViewProps {
  node: ResolvedSplit;
  /** Where this split sits in the workspace, as in `/views/root/children/1`. */
  path: string;
  renderChild: (child: ResolvedNode, path: string) => ReactNode;
  /**
   * Called with the new shares when a drag ends. Resolve `false` to snap back
   * to what the workspace says; leave it out and the drag is kept for this visit.
   */
  onResize?: (
    path: string,
    sizes: number[],
  ) => Promise<boolean> | boolean | void;
}

/** Moves the first share, taking the difference from the one beside it. */
function rebalance(shares: number[], index: number, first: number): number[] {
  const pair = shares[index]! + shares[index + 1]!;
  const clamped = Math.min(
    Math.max(first, MIN_SPLIT_SHARE),
    pair - MIN_SPLIT_SHARE,
  );
  const next = [...shares];
  next[index] = clamped;
  next[index + 1] = pair - clamped;
  return next;
}

function Divider({
  index,
  count,
  row,
  shares,
  onChange,
  onCommit,
}: {
  index: number;
  count: number;
  /** True when the panes sit side by side, so this divider runs top to bottom. */
  row: boolean;
  shares: number[];
  onChange: (shares: number[]) => void;
  onCommit: (shares: number[]) => Promise<boolean>;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    pointerId: number;
    origin: number;
    from: number[];
    span: number;
  } | null>(null);
  const [active, setActive] = useState(false);

  const start = (pointerId: number, origin: number) => {
    const container = ref.current?.parentElement;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const span =
      (row ? rect.width : rect.height) - (count - 1) * SPLIT_HANDLE;
    drag.current = { pointerId, origin, from: shares, span: Math.max(span, 1) };
    setActive(true);
  };

  const move = (pointerId: number, position: number) => {
    if (!drag.current || drag.current.pointerId !== pointerId) return;
    const travelled = ((position - drag.current.origin) / drag.current.span) * 100;
    onChange(
      rebalance(drag.current.from, index, drag.current.from[index]! + travelled),
    );
  };

  const finish = (shares: number[]) => {
    const { from } = drag.current ?? {};
    drag.current = null;
    setActive(false);
    // A drag that ends where it began changed nothing, so nothing is written.
    if (from && shares.every((share, at) => Math.abs(share - from[at]!) < 0.05)) {
      return;
    }
    void onCommit(shares);
  };

  const nudge = (direction: -1 | 1) => {
    const next = rebalance(shares, index, shares[index]! + direction * KEY_STEP);
    onChange(next);
    finish(next);
  };

  return (
    <div
      ref={ref}
      role="separator"
      tabIndex={0}
      aria-orientation={row ? "vertical" : "horizontal"}
      aria-label={row ? "调整左右分栏的宽度" : "调整上下分栏的高度"}
      aria-valuenow={Math.round(shares[index]!)}
      aria-valuemin={MIN_SPLIT_SHARE}
      aria-valuemax={100 - MIN_SPLIT_SHARE}
      className={cn(
        "group relative z-10 outline-none select-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/50",
        row ? "cursor-col-resize" : "cursor-row-resize",
      )}
      style={{ touchAction: "none" }}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        start(event.pointerId, row ? event.clientX : event.clientY);
      }}
      onPointerMove={(event) =>
        move(event.pointerId, row ? event.clientX : event.clientY)
      }
      onPointerUp={(event) => {
        if (drag.current?.pointerId !== event.pointerId) return;
        finish(shares);
      }}
      onPointerCancel={() => {
        drag.current = null;
        setActive(false);
      }}
      onKeyDown={(event) => {
        const backward = row ? "ArrowLeft" : "ArrowUp";
        const forward = row ? "ArrowRight" : "ArrowDown";
        if (event.key === backward || event.key === forward) {
          event.preventDefault();
          nudge(event.key === backward ? -1 : 1);
        }
      }}
    >
      {/* The hairline is always there; the accent shows where to grab. */}
      <span
        aria-hidden
        className={cn(
          "absolute bg-border",
          row
            ? "inset-y-0 left-1/2 w-px -translate-x-1/2"
            : "inset-x-0 top-1/2 h-px -translate-y-1/2",
        )}
      />
      <span
        aria-hidden
        className={cn(
          "absolute rounded-full bg-primary transition-opacity duration-100",
          row
            ? "inset-y-0 left-1/2 w-0.5 -translate-x-1/2"
            : "inset-x-0 top-1/2 h-0.5 -translate-y-1/2",
          active
            ? "opacity-100"
            : "opacity-0 group-hover:opacity-50 group-focus-visible:opacity-100",
        )}
      />
    </div>
  );
}

/**
 * Panes sit flush against each other, each taking a share in proportion to its
 * size, with a divider between neighbours. The shares follow the pointer while
 * a divider is dragged and are handed to the workspace when it is let go.
 */
export function SplitNodeView({
  node,
  path,
  onResize,
  renderChild,
}: SplitViewProps) {
  const row = node.direction === "row";
  const count = node.children.length;
  // The guess belongs to the shares it was drawn from: once the workspace
  // carries others, it has nothing left to do.
  const committed = node.sizes.join(",");
  const [draft, setDraft] = useState<{ from: string; sizes: number[] } | null>(
    null,
  );
  const shares = draft?.from === committed ? draft.sizes : node.sizes;

  const commit = async (next: number[]): Promise<boolean> => {
    if (!onResize) return true;
    const accepted = await onResize(path, next);
    if (accepted === false) setDraft(null);
    return accepted !== false;
  };

  const tracks: string[] = [];
  shares.forEach((share, index) => {
    tracks.push(`minmax(0, ${share}fr)`);
    if (index < count - 1) tracks.push(`${SPLIT_HANDLE}px`);
  });

  return (
    <div
      data-workspace-split
      className="grid h-full min-h-0 w-full min-w-0"
      style={{
        gridTemplateColumns: row ? tracks.join(" ") : "minmax(0, 1fr)",
        gridTemplateRows: row ? "minmax(0, 1fr)" : tracks.join(" "),
      }}
    >
      {node.children.map((child, index) => (
        <Fragment key={index}>
          <div className="min-h-0 min-w-0">
            {renderChild(child, `${path}/children/${index}`)}
          </div>
          {index < count - 1 ? (
            <Divider
              index={index}
              count={count}
              row={row}
              shares={shares}
              onChange={(sizes) => setDraft({ from: committed, sizes })}
              onCommit={commit}
            />
          ) : null}
        </Fragment>
      ))}
    </div>
  );
}
