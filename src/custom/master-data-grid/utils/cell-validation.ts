import { DEFAULT_MASTER_DATA_GRID_RESOURCES } from "../default-resources";
import type { JSONSchemaProperty, MasterDataGridResources } from "../types";
import { getTranslations } from "./translation-utils";

/** The first validation message for a cell value, or null when it is valid. */
export type CellValidator = (value: unknown) => string | null;

// zod 4.1's email and uuid patterns, copied so inline-edit validation is
// unchanged now that zod no longer ships with every grid.
const EMAIL =
  /^(?!\.)(?!.*\.\.)([A-Za-z0-9_'+\-.]*)[A-Za-z0-9_+-]@([A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$/;
const UUID =
  /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$/;

function isUrl(value: string): boolean {
  try {
    new URL(value.trim());
    return true;
  } catch {
    return false;
  }
}

function bound(template: string, placeholder: string, limit: number): string {
  return template.replace(placeholder, String(limit));
}

function typeCheck(
  property: JSONSchemaProperty,
  t?: MasterDataGridResources
): CellValidator {
  // An empty app message falls back to the English default too, as it always has.
  const textFor = (key: string): string =>
    t?.[key] || DEFAULT_MASTER_DATA_GRID_RESOURCES[key] || key;

  if (property.enum && Array.isArray(property.enum)) {
    const allowed: unknown[] = property.enum;
    const message = textFor("validation.invalidEnum");
    return (value) => (allowed.includes(value) ? null : message);
  }

  switch (property.type) {
    case "string": {
      if (property.format === "uri" || property.format === "url") {
        const message = textFor("validation.invalidUrl");
        return (value) =>
          typeof value === "string" && isUrl(value) ? null : message;
      }
      if (property.format === "uuid") {
        const message = textFor("validation.invalidUuid");
        return (value) =>
          typeof value === "string" && UUID.test(value) ? null : message;
      }
      const { minLength, maxLength, format } = property;
      return (value) => {
        if (typeof value !== "string")
          return getTranslations("validation.invalidString", t);
        if (minLength !== undefined && value.length < minLength)
          return bound(textFor("validation.minLength"), "{min}", minLength);
        if (maxLength !== undefined && value.length > maxLength)
          return bound(textFor("validation.maxLength"), "{max}", maxLength);
        if (format === "email" && !EMAIL.test(value))
          return textFor("validation.invalidEmail");
        return null;
      };
    }

    case "number":
    case "integer": {
      const integer = property.type === "integer";
      const { minimum, maximum } = property;
      return (value) => {
        if (typeof value !== "number" || !Number.isFinite(value))
          return integer
            ? textFor("validation.invalidInteger")
            : textFor("validation.invalidNumber");
        if (integer && !Number.isSafeInteger(value))
          return textFor("validation.mustBeInteger");
        if (minimum !== undefined && value < minimum)
          return bound(textFor("validation.minValue"), "{min}", minimum);
        if (maximum !== undefined && value > maximum)
          return bound(textFor("validation.maxValue"), "{max}", maximum);
        return null;
      };
    }

    case "boolean": {
      const message = textFor("validation.invalidBoolean");
      return (value) => (typeof value === "boolean" ? null : message);
    }

    default:
      return () => null;
  }
}

/**
 * Validates an inline-edited cell against its column's JSON schema, with the
 * rules and messages the grid's former zod schema produced.
 */
export function createCellValidator(
  property?: JSONSchemaProperty,
  t?: MasterDataGridResources
): CellValidator {
  if (!property) return () => null;
  const check = typeCheck(property, t);
  if (property.required) return check;
  return (value) => (value === null || value === undefined ? null : check(value));
}
