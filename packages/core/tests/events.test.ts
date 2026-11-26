import { describe, expect, it, vi } from "vitest";

import { createEventBus, type WorkspaceEvent } from "@openbuddy/core";

const selectEvent: WorkspaceEvent = {
  type: "select",
  panel: "docs",
  payload: { entity: { kind: "file", path: "docs/a.pptx" } },
};

const contextEvent: WorkspaceEvent = {
  type: "context",
  panel: "docs",
  payload: {
    entity: { kind: "file", path: "docs/a.pptx" },
    client: { x: 10, y: 20 },
  },
};

describe("createEventBus", () => {
  it("routes typed events", () => {
    const bus = createEventBus();
    const onSelect = vi.fn();
    bus.on("select", onSelect);
    bus.emit(selectEvent);
    bus.emit(contextEvent);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(selectEvent);
  });

  it("notifies onAny listeners", () => {
    const bus = createEventBus();
    const onAny = vi.fn();
    bus.onAny(onAny);
    bus.emit(selectEvent);
    bus.emit(contextEvent);
    expect(onAny).toHaveBeenCalledTimes(2);
  });

  it("unsubscribes", () => {
    const bus = createEventBus();
    const handler = vi.fn();
    const unsubscribe = bus.on("select", handler);
    unsubscribe();
    bus.emit(selectEvent);
    expect(handler).not.toHaveBeenCalled();
  });

  it("isolates listener exceptions", () => {
    const onError = vi.fn();
    const bus = createEventBus({ onError });
    const second = vi.fn();
    bus.on("select", () => {
      throw new Error("boom");
    });
    bus.on("select", second);
    bus.emit(selectEvent);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("clear removes all listeners", () => {
    const bus = createEventBus();
    const handler = vi.fn();
    bus.onAny(handler);
    bus.clear();
    bus.emit(selectEvent);
    expect(handler).not.toHaveBeenCalled();
  });
});
