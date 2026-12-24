import type {
  RiskMatrixCell,
  RiskMatrixItem,
  RiskMatrixLevel,
  RiskMatrixValue,
} from "./risk-matrix";

/** A level by its place in `levels`, or undefined without one, and the items in the order given. */
export type RiskMatrixPlace<T> = { level: number | undefined; items: T[] };

/** The first value of each id: a second one would show the same items twice. */
const unique = (values: RiskMatrixValue[]) =>
  Array.from(
    values
      .reduce(
        (byId, value) => (byId.has(value.id) ? byId : byId.set(value.id, value)),
        new Map<string, RiskMatrixValue>()
      )
      .values()
  );

/**
 * What goes in which cell: `grid[y][x]`, both from low to high as the axes are.
 * An item without a cell is in `outside`, so that none disappears silently.
 */
export function layOut<T extends RiskMatrixItem>({
  yValues,
  xValues,
  levels,
  cells,
  items,
}: {
  yValues: RiskMatrixValue[];
  xValues: RiskMatrixValue[];
  levels: RiskMatrixLevel[];
  cells: RiskMatrixCell[];
  items: T[];
}) {
  const ys = unique(yValues);
  const xs = unique(xValues);
  const grid = ys.map(() =>
    xs.map((): RiskMatrixPlace<T> => ({ level: undefined, items: [] }))
  );
  const yIndex = new Map(ys.map(({ id }, index) => [id, index]));
  const xIndex = new Map(xs.map(({ id }, index) => [id, index]));
  const levelIndex = new Map(levels.map(({ id }, index) => [id, index]));
  const find = (y = "", x = "") => grid[yIndex.get(y) ?? -1]?.[xIndex.get(x) ?? -1];

  for (const { y, x, level } of cells) {
    const place = find(y, x);
    if (place) place.level = levelIndex.get(level);
  }
  const outside: T[] = [];
  for (const item of items) {
    (find(item.y, item.x)?.items ?? outside).push(item);
  }
  return { ys, xs, grid, outside };
}

const SCALE = ["var(--success)", "var(--warning)", "var(--destructive)"];

/** The colour of a level by its place: a scale over the theme's status tokens. */
export function levelColor(index: number, count: number): string {
  const position = count > 1 ? (index / (count - 1)) * (SCALE.length - 1) : 0;
  const from = Math.floor(position);
  const share = Math.round((position - from) * 10000) / 100;
  if (share === 0) return SCALE[from] as string;
  return `color-mix(in oklab, ${SCALE[from + 1]} ${share}%, ${SCALE[from]})`;
}

/** A cell has room for numbers of up to 3 digits; a longer label needs a wide one. */
const isLong = ({ label }: RiskMatrixItem) => Array.from(label).length > 3;

/**
 * How a cell shows its items: `one` always as itself, `two`, `three` and
 * `long` as themselves in a cell that is wide enough and else as a count, and
 * `count` always as a count.
 */
export type RiskMatrixFit = "none" | "one" | "two" | "three" | "long" | "count";

export function itemFit(items: RiskMatrixItem[]): RiskMatrixFit {
  if (items.length === 0) return "none";
  if (items.some(isLong)) return items.length === 1 ? "long" : "count";
  return (["one", "two", "three"] as const)[items.length - 1] ?? "count";
}
