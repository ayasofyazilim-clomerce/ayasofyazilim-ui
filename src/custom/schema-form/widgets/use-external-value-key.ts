import { deepEquals } from "@rjsf/utils";
import { useEffect, useReducer, useRef } from "react";

/**
 * For widgets built on components that keep their own state seeded once from
 * a `defaultValue` (Selectable, DatePicker): a `key` that changes only when the
 * form value changes from OUTSIDE - a new seed, a reset, setFieldValue - and
 * not when the value is the one the widget itself just reported, which would
 * remount the component under the user (closing a popover, stealing focus).
 *
 * The form may fall back to the value from before the report for a moment: when
 * the edit clears a server error, RJSF gets new errors and with them the old
 * `formData`, right before SchemaForm has the new one. All of that happens in one
 * go, so the key waits until it is over. If the old value is still there then, the
 * app has refused the new one, and it counts as an outside value.
 *
 * Call `markEmitted(next)` right before reporting `next` through onChange.
 */
export function useExternalValueKey(value: unknown) {
  const lastSeenRef = useRef<unknown>(value);
  const generationRef = useRef(0);
  /** The values that reports of this moment have replaced. */
  const replacedRef = useRef<unknown[]>([]);
  const [, renderAgain] = useReducer((count: number) => count + 1, 0);

  let isWaiting = false;
  if (!deepEquals(value, lastSeenRef.current)) {
    isWaiting = replacedRef.current.some((old) => deepEquals(value, old));
    if (!isWaiting) {
      lastSeenRef.current = value;
      replacedRef.current = [];
      generationRef.current += 1;
    }
  }

  useEffect(() => {
    if (replacedRef.current.length === 0) return;
    const timer = setTimeout(() => {
      replacedRef.current = [];
      if (isWaiting) renderAgain();
    });
    return () => clearTimeout(timer);
  });

  const markEmitted = (next: unknown) => {
    replacedRef.current.push(lastSeenRef.current);
    lastSeenRef.current = next;
  };
  return { key: generationRef.current, markEmitted };
}
