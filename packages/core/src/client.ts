/**
 * React-safe entry point: pure types and data logic only, no Ajv/fs.
 * Client components must import from here so the validator never ships to
 * the browser.
 */
export * from "./types/workspace";
export * from "./types/registry";
export * from "./types/validation";
export * from "./types/events";
export * from "./types/revision";
export * from "./types/resolved";
export * from "./types/personalization";
export * from "./types/harness";
export * from "./types/plan";
export * from "./types/surfaces";
export * from "./generated-widget";
export * from "./buddy-memory";

export * from "./validation/capability";
export * from "./validation/issues";

export * from "./layout/arrange";
export * from "./layout/walk";

export * from "./ai/config";
export * from "./ai/diagnose";

export * from "./setup/compose";
export * from "./setup/diff";

export * from "./menus/match";
export * from "./menus/template";

export * from "./events/bus";
