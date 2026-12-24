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
