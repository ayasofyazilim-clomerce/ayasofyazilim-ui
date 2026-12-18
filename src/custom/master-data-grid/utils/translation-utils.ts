import type { Column } from "@tanstack/react-table";
import { DEFAULT_MASTER_DATA_GRID_RESOURCES } from "../default-resources";
import type { MasterDataGridResources } from "../types";

/**
 * The text for `key`: the app's resource when `t` defines it, else the English
 * default from DEFAULT_MASTER_DATA_GRID_RESOURCES, else the key itself.
 */
export function getTranslations(
  key: string,
  t?: MasterDataGridResources,
  replacements?: Record<string, string>
): string {
  let text = t?.[key] ?? DEFAULT_MASTER_DATA_GRID_RESOURCES[key] ?? key;

  if (replacements) {
    Object.entries(replacements).forEach(([placeholder, value]) => {
      // As a function, so that a `$&` in the value stays as it is.
      text = text.replace(`{${placeholder}}`, () => value);
    });
  }

  return text;
}

export function getColumnName<TData>(
  column: Column<TData> | string,
  t?: MasterDataGridResources,
  fallback?: string
): string {
  // Column labels come from the app's resources only: the English defaults
  // hold static keys such as `column.edit`, which must not rename a column
  // whose id happens to be `edit`.
  if (typeof column === "string") {
    const translationKey = `column.${column}`;
    const translated = t?.[translationKey];
    if (translated !== undefined && translated !== translationKey) {
      return translated;
    }
    return fallback ?? column;
  }
  const translationKey = `column.${column.id}`;
  if (t?.[translationKey]) {
    return t[translationKey];
  }
  const header = column.columnDef.header;
  if (typeof header === "string") {
    return header;
  }
  return fallback ?? column.id;
}
