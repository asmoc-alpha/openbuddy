import type {
  EntityRef,
  ResolvedPanel,
  WidgetEventInput,
  Workspace,
} from "@openbuddy/core/client";

import type { WorkspaceRuntime } from "./data/runtime";

export interface WidgetViewProps<P, D> {
  props: P;
  data: D;
  /** Kernel-owned selection; widgets never mutate it. */
  selection: EntityRef | null;
  /** Live tasks and agents, and which kind of workbench this is. */
  runtime?: WorkspaceRuntime;
  /** The renderer injects the panel id and routes the event to the bus. */
  emit(input: WidgetEventInput): void;
}

export interface SelectorContext {
  workspace: Workspace;
  panel: ResolvedPanel;
  runtime?: WorkspaceRuntime;
}
