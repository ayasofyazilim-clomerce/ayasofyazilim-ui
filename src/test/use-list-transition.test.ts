import { act, renderHook } from "@testing-library/react";
import { useListTransition } from "../hooks/use-list-transition";

/**
 * Every held action's resolver. React runs overlapping async actions as one across the whole
 * module, so an action a failed test left running would hold every later test's flags too.
 */
const unsettled = new Set<() => void>();

afterEach(async () => {
  await act(async () => unsettled.forEach((finish) => finish()));
  unsettled.clear();
});

/** An action that runs until the test calls `finish`. */
function held() {
  let finish!: () => void;
  const settled = new Promise<void>((resolve) => {
    finish = resolve;
  });
  unsettled.add(finish);
  return {
    action: async () => {
      await settled;
    },
    finish: () => act(async () => finish()),
  };
}

function setup() {
  return renderHook(() => useListTransition());
}

describe("useListTransition", () => {
  it("starts idle", () => {
    const { result } = setup();
    expect(result.current.pending).toBe(false);
    expect(result.current.reloading).toBe(false);
  });

  it("a row action sets pending and reloading until it settles", async () => {
    const { result } = setup();
    const rows = held();
    await act(async () => result.current.startRows(rows.action));
    expect(result.current.pending).toBe(true);
    expect(result.current.reloading).toBe(true);
    await rows.finish();
    expect(result.current.pending).toBe(false);
    expect(result.current.reloading).toBe(false);
  });

  it("a side action sets pending and never reloading", async () => {
    const { result } = setup();
    const side = held();
    await act(async () => result.current.startSide(side.action));
    expect(result.current.pending).toBe(true);
    expect(result.current.reloading).toBe(false);
    await side.finish();
    expect(result.current.pending).toBe(false);
    expect(result.current.reloading).toBe(false);
  });

  // The guard against a second useTransition for the side actions: React runs overlapping async
  // actions as one, so that transition's flag would hold until the side action ended too.
  it("a row action that lands while a side action runs stops reloading at once", async () => {
    const { result } = setup();
    const side = held();
    const rows = held();
    await act(async () => result.current.startSide(side.action));
    await act(async () => result.current.startRows(rows.action));
    expect(result.current.reloading).toBe(true);
    await rows.finish();
    expect(result.current.reloading).toBe(false);
    expect(result.current.pending).toBe(true);
    await side.finish();
    expect(result.current.pending).toBe(false);
  });

  it("a side action that ends first leaves a running row action reloading", async () => {
    const { result } = setup();
    const rows = held();
    const side = held();
    await act(async () => result.current.startRows(rows.action));
    await act(async () => result.current.startSide(side.action));
    await side.finish();
    expect(result.current.reloading).toBe(true);
    expect(result.current.pending).toBe(true);
    await rows.finish();
    expect(result.current.reloading).toBe(false);
    expect(result.current.pending).toBe(false);
  });

  it("two row actions keep reloading until both settle", async () => {
    const { result } = setup();
    const first = held();
    const second = held();
    await act(async () => result.current.startRows(first.action));
    await act(async () => result.current.startRows(second.action));
    await first.finish();
    expect(result.current.reloading).toBe(true);
    await second.finish();
    expect(result.current.reloading).toBe(false);
    expect(result.current.pending).toBe(false);
  });

  it("keeps both start functions across renders", () => {
    const { result, rerender } = setup();
    const { startRows, startSide } = result.current;
    rerender();
    expect(result.current.startRows).toBe(startRows);
    expect(result.current.startSide).toBe(startSide);
  });
});
