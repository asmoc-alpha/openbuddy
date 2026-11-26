/** Widgets never call capabilities directly; they emit these events. */

export type EntityKind = "file" | "branch" | "agent" | "rule" | "task";

export interface EntityRef {
  kind: EntityKind;
  path?: string;
  branch?: string;
  id?: string;
  name?: string;
  mime?: string;
}

export interface SelectPayload {
  entity: EntityRef;
}

export interface ContextPayload {
  entity: EntityRef;
  /** Pointer position for anchoring a context menu. */
  client?: { x: number; y: number };
}

export interface DropPayload {
  entity: EntityRef;
  target?: EntityRef;
}

export interface CommandPayload {
  command: string;
  args?: Record<string, unknown>;
}

export interface NavigatePayload {
  /** Panel/surface id the workspace should activate. */
  panelId: string;
}

export interface EventPayloads {
  select: SelectPayload;
  context: ContextPayload;
  drop: DropPayload;
  command: CommandPayload;
  navigate: NavigatePayload;
}

export type WorkspaceEvent = {
  [K in keyof EventPayloads]: {
    type: K;
    panel: string;
    payload: EventPayloads[K];
  };
}[keyof EventPayloads];

/** What a widget is allowed to emit; the renderer injects `panel`. */
export type WidgetEventInput = {
  [K in keyof EventPayloads]: {
    type: K;
    payload: EventPayloads[K];
  };
}[keyof EventPayloads];
