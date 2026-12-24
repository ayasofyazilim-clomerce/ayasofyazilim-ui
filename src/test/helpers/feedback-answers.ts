import { act } from "@testing-library/react";
import type { FeedbackActionResult } from "../../lib/feedback-item";

/** A callback whose answers the test gives, one call at a time. */
export function pendingCallback<A extends unknown[], R = FeedbackActionResult>() {
  let settle: { resolve: (value: R) => void; reject: (error: Error) => void };
  const callback = jest.fn<Promise<R>, A>(
    () =>
      new Promise((resolve, reject) => {
        settle = { resolve, reject };
      })
  );
  return {
    callback,
    answer: (value: R) => act(async () => settle.resolve(value)),
    /** No answer comes back. */
    lose: () => act(async () => settle.reject(new TypeError("Failed to fetch"))),
  };
}

/** Radix returns focus in a timeout after a dialog closes; this runs after it. */
export const settled = () =>
  act(() => new Promise((done) => setTimeout(done, 30)));

/** A place outside the control that the user can move on to. */
export function elsewhere(): HTMLElement {
  const button = document.createElement("button");
  document.body.append(button);
  return button;
}

export const NO_ANSWER =
  "No answer came back. Check your connection, then try again.";
