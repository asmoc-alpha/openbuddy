import type {
  SurfacePlacement,
  SurfacePresence,
  SurfaceRole,
} from "./surfaces";

/** The widget vocabulary: the only "bricks" AI is allowed to assemble. */

export type WidgetCategory = "content" | "side" | "overlay";

export type WidgetEventName =
  | "select"
  | "drop"
  | "context"
  | "command"
  | "navigate";

export type ComponentKind = "viewer" | "editor" | "surface" | "tool";

export interface WidgetManifest {
  name: string;
  /** What people call it. The name above is the id the data refers to. */
  displayName?: string;
  version: string;
  category: WidgetCategory;
  minSize?: { width?: number; height?: number };
  /** JSON Schema for the widget's props — the second validation layer. */
  propsSchema: Record<string, unknown>;
  events: WidgetEventName[];
  /** Capabilities this widget needs; must be covered by workspace grants. */
  dataDeps: string[];
  /** Runtime data sources injected by the harness (task.list, task.run, agent.list…). */
  dataSources?: string[];
  slots?: string[];
  /** false = registered vocabulary entry without a renderer in this build. */
  implemented: boolean;
  description?: string;
  /** Set on vocabulary entries an agent installed as data, rendered by one interpreter. */
  generated?: boolean;

  // v1 spatial-temporal surface fields (optional during migration).
  protocolVersion?: "1.0";
  kind?: ComponentKind;
  role?: SurfaceRole;
  placement?: SurfacePlacement;
  presence?: SurfacePresence;
  whenToUse?: string[];
  keywords?: string[];
  examples?: {
    title: string;
    props: Record<string, unknown>;
    note?: string;
  }[];
  commands?: string[];
}

export interface WidgetRegistry {
  get(name: string): WidgetManifest | undefined;
  has(name: string): boolean;
  all(): readonly WidgetManifest[];
}

export function createWidgetRegistry(
  manifests: readonly WidgetManifest[],
): WidgetRegistry {
  const byName = new Map(manifests.map((manifest) => [manifest.name, manifest]));
  return {
    get: (name) => byName.get(name),
    has: (name) => byName.has(name),
    all: () => manifests,
  };
}
