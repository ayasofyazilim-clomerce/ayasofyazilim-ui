import { placeLabels } from "../custom/charts/line-chart-marks.internal";
import { buildChartData } from "../custom/charts/line-chart-rows.internal";
import {
  startOfDay,
  timeTicks,
  toMoment,
} from "../custom/charts/line-chart-ticks.internal";

const utc = (iso: string) => Date.parse(iso);
const day = (t: number, timeZone: string) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(t);

describe("toMoment", () => {
  it("puts a date without a time at the start of that day in the zone", () => {
    expect(toMoment("2026-07-03", "Europe/Istanbul")).toBe(
      utc("2026-07-02T21:00:00Z"),
    );
    expect(toMoment("2026-07-03", "UTC")).toBe(utc("2026-07-03T00:00:00Z"));
  });

  it("keeps a moment as it is", () => {
    const t = utc("2026-07-03T08:30:00Z");
    expect(toMoment("2026-07-03T08:30:00Z", "Asia/Kolkata")).toBe(t);
    expect(toMoment(new Date(t), "Asia/Kolkata")).toBe(t);
    expect(toMoment(t, undefined)).toBe(t);
  });

  it("reads a time without an offset on the clock of the zone", () => {
    for (const x of ["2026-07-05T00:00:00", "2026-07-05 00:00"])
      expect(toMoment(x, "Asia/Kolkata")).toBe(utc("2026-07-04T18:30:00Z"));
    expect(toMoment("2026-07-05T12:30:15.5", "UTC")).toBe(
      utc("2026-07-05T12:30:15.500Z"),
    );
    expect(toMoment("2026-07-05T00:00:00+02:00", "Asia/Kolkata")).toBe(
      utc("2026-07-04T22:00:00Z"),
    );
  });

  it("keeps the years 0 to 99", () => {
    for (const x of ["0099-03-01", "0099-03-01T00:00:00", "0000-03-01"])
      expect(new Date(toMoment(x, "UTC")!).getUTCFullYear()).toBe(
        +x.slice(0, 4),
      );
  });

  it("leaves out an impossible date and one at the end of time, without throwing", () => {
    for (const bad of [
      "2026-02-30T00:00:00Z",
      "2026-02-30T00:00:00",
      "2026-07-05T25:00:00",
      8.64e15,
      -8.64e15,
    ])
      expect(toMoment(bad, "UTC")).toBeNull();
  });

  it("gives null for a date it cannot read", () => {
    for (const bad of ["", "soon", "2026-13-40", NaN, new Date("x")])
      expect(toMoment(bad, "UTC")).toBeNull();
  });
});

describe("startOfDay", () => {
  it("takes the first moment of a day whose midnight does not exist", () => {
    // Cairo's clock jumps from 00:00 to 01:00 on the last Friday of April.
    expect(day(startOfDay(2026, 3, 24, "Africa/Cairo"), "Africa/Cairo")).toBe(
      "2026-04-24, 01:00",
    );
  });

  it("finds midnight on both sides of a clock change", () => {
    for (const [month, date] of [
      [2, 28],
      [2, 29],
      [2, 30],
      [9, 25],
      [9, 26],
    ] as const) {
      expect(
        day(startOfDay(2026, month, date, "Europe/London"), "Europe/London"),
      ).toMatch(/00:00$/);
    }
  });
});

describe("timeTicks", () => {
  const range = (
    from: string,
    to: string,
    count: number,
    zone = "UTC",
  ): [string, string[]] => {
    const { ticks, unit } = timeTicks(
      toMoment(from, zone)!,
      toMoment(to, zone)!,
      count,
      zone,
    );
    return [unit, ticks.map((t) => day(t, zone).slice(0, 10))];
  };

  it("steps in days, weeks, months and years as the range grows", () => {
    expect(range("2026-07-01", "2026-07-05", 8)).toEqual([
      "day",
      ["2026-07-01", "2026-07-02", "2026-07-03", "2026-07-04", "2026-07-05"],
    ]);
    // Weeks start on Monday.
    expect(range("2026-07-01", "2026-07-31", 6)).toEqual([
      "day",
      ["2026-07-06", "2026-07-13", "2026-07-20", "2026-07-27"],
    ]);
    expect(range("2026-02-15", "2026-07-15", 6)).toEqual([
      "month",
      ["2026-03-01", "2026-04-01", "2026-05-01", "2026-06-01", "2026-07-01"],
    ]);
    expect(range("2025-11-15", "2026-12-15", 6)).toEqual([
      "month",
      ["2026-01-01", "2026-04-01", "2026-07-01", "2026-10-01"],
    ]);
    expect(range("2020-05-01", "2026-05-01", 8)).toEqual([
      "year",
      [
        "2021-01-01",
        "2022-01-01",
        "2023-01-01",
        "2024-01-01",
        "2025-01-01",
        "2026-01-01",
      ],
    ]);
  });

  it("never leaves the range of the data or the count", () => {
    const min = utc("2026-01-07T13:00:00Z");
    for (const days of [0.2, 1, 3, 20, 90, 400, 2000, 40000])
      for (const count of [2, 4, 9]) {
        const max = min + days * 86_400_000;
        const { ticks } = timeTicks(min, max, count, "America/New_York");
        expect(ticks.length).toBeGreaterThan(0);
        expect(ticks.length).toBeLessThanOrEqual(count);
        for (const t of ticks) {
          expect(t).toBeGreaterThanOrEqual(min);
          expect(t).toBeLessThanOrEqual(max);
        }
      }
  });

  it("works out the step of years, however far apart the dates are", () => {
    const min = utc("2026-01-01T00:00:00Z");
    const started = performance.now();
    for (const count of [2, 9]) {
      const { unit, ticks } = timeTicks(min, 1.78e15, count, "UTC");
      expect(unit).toBe("year");
      expect(ticks.length).toBeLessThanOrEqual(count);
    }
    // Trying each step on the calendar took 13 s.
    expect(performance.now() - started).toBeLessThan(2000);
  });

  it("shows times when the data lies within one day", () => {
    const min = utc("2026-07-01T08:00:00Z");
    const max = utc("2026-07-01T17:00:00Z");
    expect(timeTicks(min, max, 6, "UTC")).toEqual({
      unit: "time",
      ticks: [min, max],
    });
    expect(timeTicks(min, min, 6, "UTC").ticks).toEqual([min]);
  });

  it("stays on midnight across a clock change, in the given zone", () => {
    const { ticks } = timeTicks(
      toMoment("2026-03-26", "Europe/London")!,
      toMoment("2026-04-01", "Europe/London")!,
      8,
      "Europe/London",
    );
    expect(ticks).toHaveLength(7);
    for (const t of ticks) expect(day(t, "Europe/London")).toMatch(/00:00$/);
  });
});

describe("buildChartData", () => {
  const lines = [
    {
      key: "a",
      label: "A",
      points: [
        { x: "2026-07-05", y: 11 },
        { x: "2026-07-01", y: 10 },
        { x: "nope", y: 99 },
        { x: "2026-07-05", y: 12 },
      ],
    },
    {
      key: "b",
      label: "B",
      points: [
        { x: "2026-07-03", y: 0 },
        { x: "2026-07-05", y: null },
      ],
    },
  ];
  const band = {
    label: "Range",
    points: [
      { x: "2026-07-03", min: 1, max: 4 },
      { x: "2026-07-05", min: null, max: 4 },
    ],
  };

  it("puts every date of lines and band in one sorted list of rows", () => {
    const data = buildChartData(lines, band, "UTC");
    expect(
      data.rows.map((row) => [
        day(row.x, "UTC").slice(0, 10),
        row.l0,
        row.l1,
        row.band,
      ]),
    ).toEqual([
      ["2026-07-01", 10, undefined, undefined],
      ["2026-07-03", undefined, 0, [1, 4]],
      ["2026-07-05", 12, null, undefined],
    ]);
  });

  it("leaves out a bad date and keeps the last of two readings of one moment", () => {
    const data = buildChartData(lines, undefined, "UTC");
    expect(data.series[0]!.map((r) => r.v)).toEqual([10, 12]);
    expect(data.series[0]![1]!.point).toBe(lines[0]!.points[3]);
  });

  it("marks a band date as missing when either end is missing", () => {
    const data = buildChartData([], band, "UTC");
    expect(data.band.map((r) => [r.min, r.max])).toEqual([
      [1, 4],
      [null, null],
    ]);
  });

  it("knows whether there is any value and whether any date has a time", () => {
    expect(buildChartData(lines, band, "UTC")).toMatchObject({
      empty: false,
      withTime: false,
    });
    expect(
      buildChartData(
        [{ points: [{ x: "2026-07-01", y: null }] }],
        undefined,
        "UTC",
      ).empty,
    ).toBe(true);
    expect(
      buildChartData(
        [
          {
            points: [{ x: "2026-07-01T09:00:00Z", y: 1 }],
          },
        ],
        undefined,
        "UTC",
      ).withTime,
    ).toBe(true);
  });
});

describe("placeLabels", () => {
  const gap = (ys: number[]) => {
    const sorted = [...ys].sort((a, b) => a - b);
    return sorted.slice(1).map((y, i) => y - sorted[i]!);
  };

  it("leaves labels that do not touch where they are", () => {
    expect(placeLabels([20, 80, 50], 0, 100, 16)).toEqual([20, 80, 50]);
  });

  it("moves touching labels apart in order of height", () => {
    const placed = placeLabels([50, 52, 48], 0, 100, 16);
    expect(placed[2]!).toBeLessThan(placed[0]!);
    expect(placed[0]!).toBeLessThan(placed[1]!);
    for (const g of gap(placed)) expect(g).toBeGreaterThanOrEqual(16);
  });

  it("keeps them inside the chart", () => {
    const low = placeLabels([99, 100, 98], 0, 100, 16);
    const high = placeLabels([0, 1, 2], 0, 100, 16);
    for (const y of [...low, ...high]) {
      expect(y).toBeGreaterThanOrEqual(8);
      expect(y).toBeLessThanOrEqual(92);
    }
    for (const g of [...gap(low), ...gap(high)])
      expect(g).toBeGreaterThanOrEqual(16);
  });
});
