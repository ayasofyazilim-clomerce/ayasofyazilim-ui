import {
  blocksToPeriods,
  formatTime,
  isOnGrid,
  mergePeriods,
  minutesPerKind,
  paintPeriods,
  parseTime,
  periodsToBlocks,
  periodsToRows,
  validatePeriodRows,
  type DayPeriod,
} from "../lib/day-periods";

const E = "free";

describe("parseTime and formatTime", () => {
  it.each([
    ["06:00", 360],
    ["6:00", 360],
    ["600", 360],
    ["0600", 360],
    [" 23:45 ", 1425],
    ["00:00", 0],
  ])("reads %s", (text, minutes) => {
    expect(parseTime(text)).toBe(minutes);
  });

  it.each(["", "6", "24:30", "25:00", "12:60", "ab:cd", "12:5"])(
    "refuses %p",
    (text) => {
      expect(parseTime(text, { allowMidnight: true })).toBeNull();
    },
  );

  it("reads 24:00 only as an end", () => {
    expect(parseTime("24:00")).toBeNull();
    expect(parseTime("24:00", { allowMidnight: true })).toBe(1440);
  });

  it("formats HH:mm, with 24:00 for the end of the day", () => {
    expect(formatTime(0)).toBe("00:00");
    expect(formatTime(390)).toBe("06:30");
    expect(formatTime(1440)).toBe("24:00");
  });
});

describe("mergePeriods", () => {
  it("sorts, joins touching neighbours of one kind and drops the empty kind", () => {
    expect(
      mergePeriods(
        [
          { start: 600, end: 720, kind: "a" },
          { start: 360, end: 600, kind: "a" },
          { start: 720, end: 780, kind: E },
          { start: 780, end: 840, kind: "b" },
        ],
        E,
      ),
    ).toEqual([
      { start: 360, end: 720, kind: "a" },
      { start: 780, end: 840, kind: "b" },
    ]);
  });

  it("keeps different kinds apart and drops what is not a period", () => {
    expect(
      mergePeriods([
        { start: 0, end: 60, kind: "a" },
        { start: 60, end: 120, kind: "b" },
        { start: 200, end: 200, kind: "a" },
        { start: Number.NaN, end: 10, kind: "a" },
      ]),
    ).toEqual([
      { start: 0, end: 60, kind: "a" },
      { start: 60, end: 120, kind: "b" },
    ]);
  });
});

describe("overlapping input", () => {
  it("is resolved: a later period wins, and totals never go negative", () => {
    const overlapping: DayPeriod[] = [
      { start: 0, end: 1440, kind: "a" },
      { start: 600, end: 1200, kind: "b" },
    ];
    expect(mergePeriods(overlapping, E)).toEqual([
      { start: 0, end: 600, kind: "a" },
      { start: 600, end: 1200, kind: "b" },
      { start: 1200, end: 1440, kind: "a" },
    ]);
    expect(minutesPerKind(overlapping, E)).toEqual({ a: 840, b: 600, [E]: 0 });
    expect(paintPeriods(overlapping, 0, 60, "b", E)[0]).toEqual({ start: 0, end: 60, kind: "b" });
  });

  it("lets a period win a tie against a gap in a block", () => {
    expect(periodsToBlocks([{ start: 0, end: 15, kind: "a" }], 30, E)[0]).toBe("a");
  });
});

describe("paintPeriods", () => {
  const base: DayPeriod[] = [{ start: 360, end: 720, kind: "a" }];

  it("cuts what was there and joins the same kind", () => {
    expect(paintPeriods(base, 480, 540, "b", E)).toEqual([
      { start: 360, end: 480, kind: "a" },
      { start: 480, end: 540, kind: "b" },
      { start: 540, end: 720, kind: "a" },
    ]);
    expect(paintPeriods(base, 720, 780, "a", E)).toEqual([
      { start: 360, end: 780, kind: "a" },
    ]);
  });

  it("clears with the empty kind", () => {
    expect(paintPeriods(base, 360, 720, E, E)).toEqual([]);
  });

  it("leaves a period that is off the grid alone outside the painted range", () => {
    const off: DayPeriod[] = [{ start: 370, end: 725, kind: "a" }];
    expect(paintPeriods(off, 480, 510, "b", E)).toEqual([
      { start: 370, end: 480, kind: "a" },
      { start: 480, end: 510, kind: "b" },
      { start: 510, end: 725, kind: "a" },
    ]);
  });

  it("takes the range in either direction", () => {
    expect(paintPeriods([], 90, 30, "a", E)).toEqual([
      { start: 30, end: 90, kind: "a" },
    ]);
  });
});

describe("blocks", () => {
  it("round trips periods on the grid", () => {
    const periods: DayPeriod[] = [
      { start: 360, end: 720, kind: "a" },
      { start: 780, end: 1440, kind: "b" },
    ];
    const blocks = periodsToBlocks(periods, 30, E);
    expect(blocks).toHaveLength(48);
    expect(blocks[12]).toBe("a");
    expect(blocks[24]).toBe(E);
    expect(blocks[47]).toBe("b");
    expect(blocksToPeriods(blocks, 30, E)).toEqual(periods);
  });

  it("works for 15 and 60 minute blocks", () => {
    expect(periodsToBlocks([], 15, E)).toHaveLength(96);
    expect(periodsToBlocks([], 60, E)).toHaveLength(24);
  });

  it("gives a part-covered block the kind that covers most of it", () => {
    const blocks = periodsToBlocks(
      [{ start: 370, end: 380, kind: "a" }],
      30,
      E,
    );
    expect(blocks[12]).toBe(E);
    const more = periodsToBlocks([{ start: 360, end: 380, kind: "a" }], 30, E);
    expect(more[12]).toBe("a");
  });

  it("shows an unknown kind as its own id", () => {
    expect(periodsToBlocks([{ start: 0, end: 30, kind: "zz" }], 30, E)[0]).toBe(
      "zz",
    );
  });
});

describe("minutesPerKind and isOnGrid", () => {
  const periods: DayPeriod[] = [
    { start: 360, end: 720, kind: "a" },
    { start: 780, end: 840, kind: "a" },
  ];
  it("totals per kind and counts gaps under the empty kind when given", () => {
    expect(minutesPerKind(periods)).toEqual({ a: 420 });
    expect(minutesPerKind(periods, E)).toEqual({ a: 420, [E]: 1020 });
  });
  it("tells whether times sit on the block size", () => {
    expect(isOnGrid(periods, 30)).toBe(true);
    expect(isOnGrid([{ start: 370, end: 400, kind: "a" }], 30)).toBe(false);
  });
});

describe("validatePeriodRows", () => {
  const options = {
    blockMinutes: 30 as const,
    kinds: ["a", "b"],
    emptyKind: E,
  };
  const codes = (rows: Parameters<typeof validatePeriodRows>[0]) =>
    validatePeriodRows(rows, options).errors.map(
      (e) => `${e.row}:${e.field}:${e.code}`,
    );

  it("accepts rows and returns sorted, joined periods; midnight ends the day", () => {
    const { periods, errors } = validatePeriodRows(
      [
        { start: "18:00", end: "24:00", kind: "b" },
        { start: "6:00", end: "12:00", kind: "a" },
        { start: "12:00", end: "13:00", kind: "a" },
      ],
      options,
    );
    expect(errors).toEqual([]);
    expect(periods).toEqual([
      { start: 360, end: 780, kind: "a" },
      { start: 1080, end: 1440, kind: "b" },
    ]);
  });

  it("accepts no rows and skips a row with nothing in it", () => {
    expect(validatePeriodRows([], options).periods).toEqual([]);
    expect(
      validatePeriodRows([{ start: "", end: "", kind: "" }], options).periods,
    ).toEqual([]);
  });

  it("flags a time that is not a time, or not on the block size", () => {
    expect(codes([{ start: "6am", end: "12:00", kind: "a" }])).toEqual([
      "0:start:invalid-time",
    ]);
    expect(codes([{ start: "06:10", end: "12:00", kind: "a" }])).toEqual([
      "0:start:off-grid",
    ]);
    expect(codes([{ start: "06:00", end: "12:20", kind: "a" }])).toEqual([
      "0:end:off-grid",
    ]);
  });

  it("flags 24:00 as a start", () => {
    expect(codes([{ start: "24:00", end: "24:00", kind: "a" }])).toContain(
      "0:start:invalid-time",
    );
  });

  it("flags a period that runs backwards or has no length", () => {
    expect(codes([{ start: "12:00", end: "06:00", kind: "a" }])).toEqual([
      "0:end:not-after-start",
    ]);
    expect(codes([{ start: "12:00", end: "12:00", kind: "a" }])).toEqual([
      "0:end:not-after-start",
    ]);
  });

  it("flags overlap on the later row, and lets periods touch", () => {
    expect(
      codes([
        { start: "06:00", end: "12:00", kind: "a" },
        { start: "11:30", end: "13:00", kind: "b" },
      ]),
    ).toEqual(["1:start:overlap"]);
    expect(
      codes([
        { start: "06:00", end: "12:00", kind: "a" },
        { start: "12:00", end: "13:00", kind: "b" },
      ]),
    ).toEqual([]);
  });

  it("lists a row's errors start, end, kind", () => {
    expect(
      codes([
        { start: "06:00", end: "18:00", kind: "a" },
        { start: "08:00", end: "09:00", kind: "" },
      ])
    ).toEqual(["1:start:overlap", "1:kind:missing-kind"]);
  });

  it("flags every row that overlaps an earlier, longer one", () => {
    expect(
      codes([
        { start: "06:00", end: "18:00", kind: "a" },
        { start: "08:00", end: "09:00", kind: "b" },
        { start: "10:00", end: "11:00", kind: "b" },
      ])
    ).toEqual(["1:start:overlap", "2:start:overlap"]);
  });

  it("flags a missing, empty or unknown kind", () => {
    expect(codes([{ start: "06:00", end: "07:00", kind: "" }])).toEqual([
      "0:kind:missing-kind",
    ]);
    expect(codes([{ start: "06:00", end: "07:00", kind: E }])).toEqual([
      "0:kind:missing-kind",
    ]);
    expect(codes([{ start: "06:00", end: "07:00", kind: "zz" }])).toEqual([
      "0:kind:unknown-kind",
    ]);
  });

  it("round trips through periodsToRows", () => {
    const periods: DayPeriod[] = [{ start: 360, end: 1440, kind: "a" }];
    expect(validatePeriodRows(periodsToRows(periods), options).periods).toEqual(
      periods,
    );
  });
});

describe("mergePeriods with an empty period", () => {
  it("lets a later empty period cut what is there and keeps nothing of itself", () => {
    expect(
      mergePeriods(
        [
          { start: 0, end: 1440, kind: "a" },
          { start: 600, end: 720, kind: "free" },
        ],
        "free",
      ),
    ).toEqual([
      { start: 0, end: 600, kind: "a" },
      { start: 720, end: 1440, kind: "a" },
    ]);
  });

  it("lets an earlier empty period lose to a later one, as any overlap does", () => {
    expect(
      mergePeriods(
        [
          { start: 600, end: 720, kind: "free" },
          { start: 0, end: 1440, kind: "a" },
        ],
        "free",
      ),
    ).toEqual([{ start: 0, end: 1440, kind: "a" }]);
  });

  it("clamps periods to the day", () => {
    expect(
      mergePeriods([{ start: -60, end: 2000, kind: "a" }], "free"),
    ).toEqual([{ start: 0, end: 1440, kind: "a" }]);
  });
});
