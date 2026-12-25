import { itemFit, layOut, levelColor } from "../custom/risk-matrix.internal";
import type { RiskMatrixItem } from "../custom/risk-matrix";

const values = (...ids: string[]) =>
  ids.map((id) => ({ id, label: id.toUpperCase() }));

const levels = ["low", "medium", "high"].map((id) => ({
  id,
  label: id,
  mark: id[0] as string,
}));

const item = (id: string, x?: string, y?: string): RiskMatrixItem => ({
  id,
  label: id,
  x,
  y,
});

const base = {
  yValues: values("minor", "major"),
  xValues: values("rare", "likely"),
  levels,
  cells: [],
  items: [] as RiskMatrixItem[],
};

const ids = (items: RiskMatrixItem[] | undefined) =>
  items?.map(({ id }) => id);

describe("layOut", () => {
  it("puts items in their cells, in the order given", () => {
    const { grid, outside } = layOut({
      ...base,
      items: [
        item("9", "likely", "major"),
        item("1", "rare", "minor"),
        item("4", "likely", "major"),
      ],
    });
    expect(ids(grid[1]?.[1]?.items)).toEqual(["9", "4"]);
    expect(ids(grid[0]?.[0]?.items)).toEqual(["1"]);
    expect(ids(grid[0]?.[1]?.items)).toEqual([]);
    expect(outside).toEqual([]);
  });

  it("keeps an item without a value, or with an unknown one, outside", () => {
    const { grid, outside } = layOut({
      ...base,
      items: [
        item("a"),
        item("b", "rare"),
        item("c", undefined, "major"),
        item("d", "gone", "major"),
        item("e", "rare", "gone"),
      ],
    });
    expect(ids(outside)).toEqual(["a", "b", "c", "d", "e"]);
    expect(grid.flat().flatMap((cell) => cell.items)).toEqual([]);
  });

  it("gives no level to an unknown level or a missing cell, and takes the last of two", () => {
    const { grid } = layOut({
      ...base,
      cells: [
        { x: "rare", y: "minor", level: "high" },
        { x: "rare", y: "minor", level: "low" },
        { x: "likely", y: "minor", level: "severe" },
        { x: "likely", y: "major", level: "high" },
        { x: "gone", y: "major", level: "high" },
      ],
    });
    expect(grid.map((row) => row.map((cell) => cell.level))).toEqual([
      [0, undefined],
      [undefined, 2],
    ]);
    const none = layOut({
      ...base,
      levels: [],
      cells: [{ x: "rare", y: "minor", level: "low" }],
    });
    expect(none.grid.flat().every((cell) => cell.level === undefined)).toBe(
      true
    );
  });

  it("draws a value that is twice on an axis once, with its items once", () => {
    const { ys, xs, grid } = layOut({
      ...base,
      xValues: [...values("rare", "likely"), { id: "rare", label: "Again" }],
      items: [item("1", "rare", "major")],
    });
    expect(ys).toHaveLength(2);
    expect(xs.map(({ label }) => label)).toEqual(["RARE", "LIKELY"]);
    expect(grid.flat().flatMap((cell) => ids(cell.items))).toEqual(["1"]);
  });
});

describe("levelColor", () => {
  const scale = (count: number) =>
    Array.from({ length: count }, (_, index) => levelColor(index, count));

  it("goes from success over warning to destructive", () => {
    expect(scale(1)).toEqual(["var(--success)"]);
    expect(scale(2)).toEqual(["var(--success)", "var(--destructive)"]);
    expect(scale(3)).toEqual([
      "var(--success)",
      "var(--warning)",
      "var(--destructive)",
    ]);
    expect(scale(5)).toEqual([
      "var(--success)",
      "color-mix(in oklab, var(--warning) 50%, var(--success))",
      "var(--warning)",
      "color-mix(in oklab, var(--destructive) 50%, var(--warning))",
      "var(--destructive)",
    ]);
  });
});

describe("itemFit", () => {
  const labels = (...texts: string[]) =>
    texts.map((label, id) => ({ id: String(id), label }));

  it.each([
    [[], "none"],
    [["12"], "one"],
    [["123", "4"], "two"],
    [["1", "2", "3"], "three"],
    [["1", "2", "3", "4"], "count"],
    [["R-12"], "long"],
    [["1", "R-12"], "count"],
    [["1", "2", "R-12"], "count"],
  ])("%j is %s", (texts, fit) => {
    expect(itemFit(labels(...texts))).toBe(fit);
  });
});
