"use client";

import { useState, type DragEvent, type ReactNode } from "react";

import type { DropZone } from "@openbuddy/core/client";
import { cn } from "@openbuddy/ui/lib/utils";

/**
 * Dragging a panel from one place to another on a canvas, with the browser's
 * own drag and drop. A dragged panel carries its id under a type only this
 * app writes, so nothing else dropped on a desk is mistaken for a panel.
 */

export const PANEL_MIME = "application/x-openbuddy-panel";

/** How close to an edge a drop must be to mean "beside" rather than "into". */
const EDGE = 0.28;

/**
 * Where on a pane a point lands. The nearest edge wins when the point is
 * within its band; the middle of the pane means "put it in with this one".
 */
export function zoneAt(
  clientX: number,
  clientY: number,
  rect: DOMRect,
): DropZone {
  const x = (clientX - rect.left) / Math.max(rect.width, 1);
  const y = (clientY - rect.top) / Math.max(rect.height, 1);
  const edges: [DropZone, number][] = [
    ["left", x],
    ["right", 1 - x],
    ["top", y],
    ["bottom", 1 - y],
  ];
  const [nearest, distance] = edges.reduce((best, edge) =>
    edge[1] < best[1] ? edge : best,
  );
  return distance < EDGE ? nearest : "center";
}

function carriesPanel(event: DragEvent): boolean {
  return Array.from(event.dataTransfer.types).includes(PANEL_MIME);
}

export function startPanelDrag(event: DragEvent, panelId: string): void {
  event.dataTransfer.setData(PANEL_MIME, panelId);
  event.dataTransfer.effectAllowed = "move";
}

export interface PanelDrop {
  panelId: string;
  zone: DropZone;
}

/** Where the panel being dragged is over this pane, and which drag that was. */
interface Hover {
  dragging: string;
  zone: DropZone;
}

const ZONE_CLASS: Record<DropZone, string> = {
  left: "inset-y-[3px] left-[3px] w-1/3",
  right: "inset-y-[3px] right-[3px] w-1/3",
  top: "inset-x-[3px] top-[3px] h-1/3",
  bottom: "inset-x-[3px] bottom-[3px] h-1/3",
  center: "inset-[28%]",
};

/**
 * A pane that a panel can be dropped on. While a panel is dragged over it,
 * the place the panel would land is lit up.
 */
export function DropTarget({
  targetId,
  dragging,
  groupable,
  onDrop,
  children,
}: {
  targetId: string;
  /** The panel being dragged, if any. */
  dragging: string | null;
  /**
   * Whether a drop in the middle would make a tab group. It would not when
   * either panel is the kind that cannot sit in one, so the middle is then
   * not offered as a landing place at all.
   */
  groupable: boolean;
  onDrop: (drop: PanelDrop) => void;
  children: ReactNode;
}) {
  const [hover, setHover] = useState<Hover | null>(null);
  const accepts = dragging !== null && dragging !== targetId;
  // However a drag ends — dropped, cancelled, let go outside the window —
  // nothing is being dragged any more, so nothing is lit up as a landing place.
  const zone = hover?.dragging === dragging ? hover.zone : null;

  return (
    <div
      className="relative flex h-full min-h-0 min-w-0 flex-col"
      onDragOver={(event) => {
        if (dragging === null || !accepts || !carriesPanel(event)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        const landed = zoneAt(
          event.clientX,
          event.clientY,
          event.currentTarget.getBoundingClientRect(),
        );
        if (landed === "center" && !groupable) {
          setHover(null);
          return;
        }
        setHover((current) =>
          current?.dragging === dragging && current.zone === landed
            ? current
            : { dragging, zone: landed },
        );
      }}
      onDragLeave={(event) => {
        // Moving into a child fires this too; only a real exit clears the zone.
        if (
          event.relatedTarget instanceof Node &&
          event.currentTarget.contains(event.relatedTarget)
        ) {
          return;
        }
        setHover(null);
      }}
      onDrop={(event) => {
        event.preventDefault();
        const landed = zone;
        setHover(null);
        const panelId = event.dataTransfer.getData(PANEL_MIME);
        if (!accepts || !landed || !panelId) return;
        onDrop({ panelId, zone: landed });
      }}
    >
      {children}
      {zone ? (
        <div className="fade-in pointer-events-none absolute inset-0 z-30">
          <div
            className={cn(
              "absolute rounded-md bg-primary/15 ring-2 ring-primary/50 ring-inset",
              ZONE_CLASS[zone],
            )}
          />
        </div>
      ) : null}
    </div>
  );
}
