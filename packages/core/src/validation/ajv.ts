import Ajv2020, { type ErrorObject, type ValidateFunction } from "ajv/dist/2020.js";
import addFormats from "ajv-formats";

import type { WidgetManifest } from "../types/registry";

const ajv = new Ajv2020({
  allErrors: true,
  strict: true,
  validateFormats: true,
});

addFormats(ajv);

const workspaceValidatorsById = new Map<string, ValidateFunction>();
const workspaceValidatorsByObject = new WeakMap<object, ValidateFunction>();

function schemaId(schema: object): string | undefined {
  const id = (schema as { $id?: unknown }).$id;
  return typeof id === "string" ? id : undefined;
}

export function getWorkspaceValidator(schema: object): ValidateFunction {
  const id = schemaId(schema);
  const cachedById = id ? workspaceValidatorsById.get(id) : undefined;
  if (cachedById) return cachedById;

  let validator = workspaceValidatorsByObject.get(schema);
  if (!validator) {
    validator = ajv.compile(schema);
    workspaceValidatorsByObject.set(schema, validator);
    if (id) workspaceValidatorsById.set(id, validator);
  }
  return validator;
}

const widgetValidators = new Map<string, ValidateFunction>();

export interface WidgetPropsResult {
  valid: boolean;
  errors: ErrorObject[];
}

export function validateWidgetProps(
  manifest: Pick<WidgetManifest, "name" | "version" | "propsSchema">,
  props: unknown,
): WidgetPropsResult {
  const key = `${manifest.name}@${manifest.version}`;
  let validator = widgetValidators.get(key);
  if (!validator) {
    validator = ajv.compile(manifest.propsSchema);
    widgetValidators.set(key, validator);
  }
  const valid = validator(props);
  return { valid, errors: valid ? [] : [...(validator.errors ?? [])] };
}
