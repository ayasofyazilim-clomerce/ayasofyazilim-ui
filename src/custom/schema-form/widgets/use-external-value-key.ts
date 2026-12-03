import { deepEquals } from "@rjsf/utils";
import { useRef } from "react";

/**
 * For widgets built on components that keep their own state seeded once from
 * a `defaultValue` (Selectable, DatePicker): a `key` that changes only when the
 * form value changes from OUTSIDE - a new seed, a reset, setFieldValue - and
 * not when the value is the one the widget itself just reported, which would
 * remount the component under the user (closing a popover, stealing focus).
 *
 * Call `markEmitted(next)` right before reporting `next` through onChange.
 */
export function useExternalValueKey(value: unknown) {
  const lastSeenRef = useRef<unknown>(value);
  const generationRef = useRef(0);
  if (!deepEquals(value, lastSeenRef.current)) {
    lastSeenRef.current = value;
    generationRef.current += 1;
  }
  const markEmitted = (next: unknown) => {
    lastSeenRef.current = next;
  };
  return { key: generationRef.current, markEmitted };
}
