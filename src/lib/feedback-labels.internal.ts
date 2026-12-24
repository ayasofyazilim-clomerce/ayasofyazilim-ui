import type { FeedbackLabelsInput } from "@ayasofyazilim-clomerce/ui/lib/feedback-labels";

/** `labels` over `defaults`, level by level; an `undefined` one keeps its default. */
export function mergeFeedbackLabels<T extends object>(
  defaults: T,
  labels: FeedbackLabelsInput<T> | undefined
): T {
  const given = (labels ?? {}) as Partial<Record<keyof T, unknown>>;
  const merged = { ...defaults };
  for (const key of Object.keys(defaults) as (keyof T)[]) {
    const value = given[key];
    if (value === undefined || value === null) continue;
    const fallback = defaults[key];
    merged[key] = (
      typeof fallback === "object" && fallback !== null
        ? mergeFeedbackLabels<object>(fallback, value)
        : value
    ) as T[keyof T];
  }
  return merged;
}
