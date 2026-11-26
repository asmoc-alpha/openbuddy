"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

import {
  createEventBus,
  type EventBus,
  type WorkspaceEvent,
} from "@openbuddy/core/client";

const EventBusContext = createContext<EventBus | null>(null);

export function EventBusProvider({ children }: { children: ReactNode }) {
  const [bus] = useState(() => createEventBus());
  return (
    <EventBusContext.Provider value={bus}>{children}</EventBusContext.Provider>
  );
}

export function useEventBus(): EventBus {
  const bus = useContext(EventBusContext);
  if (!bus) {
    throw new Error("useEventBus must be used inside <EventBusProvider>");
  }
  return bus;
}

export function useWorkspaceEvent<T extends WorkspaceEvent["type"]>(
  type: T,
  handler: (event: Extract<WorkspaceEvent, { type: T }>) => void,
): void {
  const bus = useEventBus();
  useEffect(() => bus.on(type, handler), [bus, type, handler]);
}
