import type { FeedbackLabelsInput } from "@ayasofyazilim-clomerce/ui/lib/feedback-labels";

const isGroup = (value: unknown): value is object =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * `labels` over `defaults`, level by level; an `undefined` one keeps its
 * default. A label without a default (the notes view has its own) is kept.
 */
export function mergeFeedbackLabels<T extends object>(
  defaults: T,
  labels: FeedbackLabelsInput<NoInfer<T>> | undefined
): T {
  const merged = { ...defaults } as Record<string, unknown>;
  for (const [key, value] of Object.entries(labels ?? {})) {
    if (value === undefined || value === null) continue;
    const fallback = merged[key];
    merged[key] =
      isGroup(fallback) && isGroup(value)
        ? mergeFeedbackLabels<object>(fallback, value)
        : value;
  }
  return merged as T;
}

/**
 * The label of a value the service sent, or the value itself when it has none.
 * Own keys only: a value such as `constructor` is a name on every object.
 */
export function labelOf<T extends string | undefined>(
  labels: Readonly<Record<string, string>>,
  value: T
): string | T {
  return value !== undefined && Object.hasOwn(labels, value)
    ? (labels[value] ?? value)
    : value;
}
