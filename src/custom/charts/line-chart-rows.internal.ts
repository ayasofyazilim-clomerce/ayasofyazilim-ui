import { isStartOfDay, toMoment } from "./line-chart-ticks.internal";

type X = string | number | Date;
export type Reading<P> = { t: number; v: number | null; point: P };
export type BandReading = { t: number; min: number | null; max: number | null };
/** One date of the chart, with the values of lines `l0`, `l1`, … and of the band. */
export type Row = {
  x: number;
  band?: [number, number];
  [line: `l${number}`]: number | null | undefined;
};

const finite = (v: number | null): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;

/** The points by moment, sorted; a bad date is left out and the last of two points at one moment wins. */
function byMoment<P extends { x: X }>(
  points: P[],
  timeZone: string | undefined,
): [number, P][] {
  const moments = new Map<number, P>();
  for (const point of points) {
    const t = toMoment(point.x, timeZone);
    if (t !== null) moments.set(t, point);
  }
  return [...moments].sort((a, b) => a[0] - b[0]);
}

export function buildChartData<P extends { x: X; y: number | null }>(
  lines: { points: P[] }[],
  band:
    | { points: { x: X; min: number | null; max: number | null }[] }
    | undefined,
  timeZone: string | undefined,
) {
  const rows = new Map<number, Row>();
  const row = (x: number) => {
    let found = rows.get(x);
    if (!found) rows.set(x, (found = { x }));
    return found;
  };
  let low = Infinity;
  let high = -Infinity;
  const see = (...values: number[]) => {
    low = Math.min(low, ...values);
    high = Math.max(high, ...values);
  };

  const series = lines.map((line, i) =>
    byMoment(line.points, timeZone).map(([t, point]): Reading<P> => {
      const v = finite(point.y);
      row(t)[`l${i}`] = v;
      if (v !== null) see(v);
      return { t, v, point };
    }),
  );
  const ranges = byMoment(band?.points ?? [], timeZone).map(
    ([t, point]): BandReading => {
      const min = finite(point.min);
      const max = finite(point.max);
      const found = row(t);
      if (min === null || max === null) return { t, min: null, max: null };
      found.band = [min, max];
      see(min, max);
      return { t, min, max };
    },
  );

  const sorted = [...rows.values()].sort((a, b) => a.x - b.x);
  return {
    rows: sorted,
    series,
    band: ranges,
    empty: low > high,
    /** How far the values spread, or their size when they are all alike. */
    span: high - low || Math.abs(high) || 1,
    /** True when some date has a time of day, so the default texts show it. */
    withTime: sorted.some((r) => !isStartOfDay(r.x, timeZone)),
  };
}
