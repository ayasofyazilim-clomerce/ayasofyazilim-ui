"use client";

import * as React from "react";
import { toast } from "@ayasofyazilim-clomerce/ui/components/sonner";
import type { FeedbackActionResult } from "@ayasofyazilim-clomerce/ui/lib/feedback-item";

/** The answer of an app's callback; one that throws or rejects is a failure that says `noAnswer`. */
export async function answerOf<T>(
  call: () => Promise<T>,
  noAnswer: string
): Promise<T | { ok: false; message: string }> {
  try {
    return await call();
  } catch {
    return { ok: false, message: noAnswer };
  }
}

/**
 * Runs one callback at a time and shows the message of a failure. `run` gives
 * whether it worked, or `null` when another one was still running: then it did
 * not call anything. It never rejects.
 */
export function useFeedbackAction(noAnswer: string) {
  const running = React.useRef(false);
  const [busy, setBusy] = React.useState(false);

  async function run(
    call: () => Promise<FeedbackActionResult>
  ): Promise<boolean | null> {
    if (running.current) return null;
    running.current = true;
    setBusy(true);
    const result = await answerOf(call, noAnswer);
    running.current = false;
    setBusy(false);
    if (!result.ok && result.message) toast.error(result.message);
    return result.ok;
  }

  return { busy, run };
}
