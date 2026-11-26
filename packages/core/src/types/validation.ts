import type { WidgetRegistry } from "./registry";
import type { Workspace } from "./workspace";

export type IssueSeverity = "error" | "warning";

export interface ValidationIssue {
  /** Stable machine-readable code, e.g. "missing-grant", "unknown-widget". */
  code: string;
  /** JSON Pointer into the validating document. */
  path: string;
  message: string;
  severity: IssueSeverity;
  details?: Record<string, unknown>;
}

export interface ValidationContext {
  /** Parsed schema/workspace.schema.json. */
  schema: object;
  registry: WidgetRegistry;
  /** Capabilities that never require a grant (kernel built-ins). */
  builtinCapabilities?: readonly string[];
}

export type ValidationResult =
  | {
      ok: true;
      workspace: Workspace;
      errors: ValidationIssue[];
      warnings: ValidationIssue[];
    }
  | {
      ok: false;
      workspace?: undefined;
      errors: ValidationIssue[];
      warnings: ValidationIssue[];
    };
