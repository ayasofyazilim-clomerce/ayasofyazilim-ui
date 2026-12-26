import { act, renderHook } from "@testing-library/react";
import { useExternalValueKey } from "../custom/schema-form/widgets/use-external-value-key";

describe("useExternalValueKey", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const setup = (value: unknown) =>
    renderHook((props: { value: unknown }) => useExternalValueKey(props.value), {
      initialProps: { value },
    });

  it("keeps the key for a reported value, also when the form falls back for a moment", () => {
    const { result, rerender } = setup("a");
    const { key } = result.current;
    result.current.markEmitted("b");
    result.current.markEmitted("c");
    rerender({ value: "c" });
    rerender({ value: "a" });
    rerender({ value: "b" });
    rerender({ value: "c" });
    act(() => jest.runAllTimers());
    expect(result.current.key).toBe(key);
  });

  it("changes the key when the reported value does not follow", () => {
    const { result, rerender } = setup("a");
    const { key } = result.current;
    result.current.markEmitted("b");
    rerender({ value: "a" });
    expect(result.current.key).toBe(key);
    act(() => jest.runAllTimers());
    expect(result.current.key).not.toBe(key);
  });

  it("changes the key for an outside value, also back to the one before a report", () => {
    const { result, rerender } = setup("a");
    const { key } = result.current;
    result.current.markEmitted("b");
    rerender({ value: "b" });
    act(() => jest.runAllTimers());
    rerender({ value: "a" });
    expect(result.current.key).toBe(key + 1);
    rerender({ value: "z" });
    expect(result.current.key).toBe(key + 2);
  });
});
