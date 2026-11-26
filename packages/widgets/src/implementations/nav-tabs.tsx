"use client";

import { cn } from "@openbuddy/ui/lib/utils";

import type { NavTabsData } from "../data/types";
import type { WidgetViewProps } from "../widget-types";

export interface NavTabsItem {
  id: string;
  label: string;
}

export interface NavTabsProps {
  items: NavTabsItem[];
  orientation?: "horizontal" | "vertical";
  activeId?: string;
}

function itemsOf(props: NavTabsProps): NavTabsItem[] {
  if (!Array.isArray(props.items)) return [];
  return props.items.filter(
    (item): item is NavTabsItem =>
      typeof item === "object" &&
      item !== null &&
      typeof item.id === "string" &&
      typeof item.label === "string",
  );
}

/**
 * Across the top of a desk the navigation is a row of tabs, the chosen one
 * inked and underlined on the bar's own rule. Down a rail it is a list of
 * destinations, the chosen one lifted out of the surface.
 */
export function NavTabsView({
  props,
  data,
  emit,
}: WidgetViewProps<NavTabsProps, NavTabsData>) {
  const items = itemsOf(props);
  const active = data.activeId ?? props.activeId ?? null;
  const vertical = props.orientation === "vertical";

  if (items.length === 0) {
    return (
      <span className="px-4 text-xs text-muted-foreground">导航未配置</span>
    );
  }

  return (
    <nav
      aria-label="工作台导航"
      className={cn(
        "flex",
        vertical
          ? "w-full flex-col items-stretch gap-0.5"
          : "h-full items-stretch gap-4 px-4",
      )}
    >
      {items.map((item) => {
        const selected = item.id === active;
        return (
          <button
            key={item.id}
            type="button"
            aria-current={selected ? "page" : undefined}
            onClick={() =>
              emit({ type: "navigate", payload: { panelId: item.id } })
            }
            className={cn(
              "cursor-pointer text-[13px] font-medium transition-colors",
              vertical
                ? cn(
                    "rounded-md px-2 py-1.5 text-left",
                    selected
                      ? "bg-accent text-foreground"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground",
                  )
                : cn(
                    "relative -mb-px flex items-center px-0.5",
                    selected
                      ? "text-foreground after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  ),
            )}
          >
            {item.label}
          </button>
        );
      })}
    </nav>
  );
}
