import type { WorkspaceEvent } from "../types/events";

type EventOfType<T extends WorkspaceEvent["type"]> = Extract<
  WorkspaceEvent,
  { type: T }
>;

type AnyHandler = (event: WorkspaceEvent) => void;

export interface EventBus {
  emit(event: WorkspaceEvent): void;
  on<T extends WorkspaceEvent["type"]>(
    type: T,
    handler: (event: EventOfType<T>) => void,
  ): () => void;
  onAny(handler: AnyHandler): () => void;
  clear(): void;
}

export interface EventBusOptions {
  /** Listener exceptions are isolated so one widget cannot break routing. */
  onError?: (error: unknown, event: WorkspaceEvent) => void;
}

export function createEventBus(options: EventBusOptions = {}): EventBus {
  const byType = new Map<string, Set<AnyHandler>>();
  const anyHandlers = new Set<AnyHandler>();

  const callSafely = (handler: AnyHandler, event: WorkspaceEvent): void => {
    try {
      handler(event);
    } catch (error) {
      options.onError?.(error, event);
    }
  };

  return {
    emit(event) {
      for (const handler of byType.get(event.type) ?? []) {
        callSafely(handler, event);
      }
      for (const handler of anyHandlers) {
        callSafely(handler, event);
      }
    },

    on(type, handler) {
      let handlers = byType.get(type);
      if (!handlers) {
        handlers = new Set();
        byType.set(type, handlers);
      }
      const wrapped = handler as AnyHandler;
      handlers.add(wrapped);
      return () => {
        handlers.delete(wrapped);
      };
    },

    onAny(handler) {
      anyHandlers.add(handler);
      return () => {
        anyHandlers.delete(handler);
      };
    },

    clear() {
      byType.clear();
      anyHandlers.clear();
    },
  };
}
