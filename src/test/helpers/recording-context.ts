/**
 * A stand-in for a canvas 2D context that records what is drawn. jsdom has no canvas, and Jest mocks the `canvas`
 * package, so drawing code is written against a small context type and tested with this.
 */
export interface RecordedCall {
  name: string;
  args: unknown[];
  /** The context's properties (colours, line width, font) at the moment of the call. */
  state: Record<string, unknown>;
}

export function recordingContext() {
  const calls: RecordedCall[] = [];
  const state: Record<string, unknown> = {};
  const context = new Proxy(
    {},
    {
      get(_target, property) {
        const name = String(property);
        if (name in state) return state[name];
        return (...args: unknown[]) => {
          calls.push({ name, args, state: { ...state } });
        };
      },
      set(_target, property, value) {
        state[String(property)] = value;
        return true;
      },
    },
  ) as unknown as CanvasRenderingContext2D;
  return {
    context,
    calls,
    named: (name: string) => calls.filter((call) => call.name === name),
  };
}
