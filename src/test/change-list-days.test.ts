/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReactNode } from "react";
import {
  groupChangesByDay,
  type ChangeListDatedEntry,
} from "@ayasofyazilim-clomerce/ui/lib/change-list-days";

function entry(
  id: string,
  dateTime: string | Date,
  extra: Partial<ChangeListDatedEntry> = {},
): ChangeListDatedEntry {
  return { id, who: "sam", action: "changed a field", dateTime, ...extra };
}

/** The day ids and, in each, the entry ids: the shape a test reads. */
function shape(days: ReturnType<typeof groupChangesByDay>) {
  return days.map((day) => [day.id, day.entries.map((e) => e.id)]);
}

describe("groupChangesByDay", () => {
  it("runs on a server, without a DOM", () => {
    expect(typeof window).toBe("undefined");
    expect(
      groupChangesByDay([entry("a", "2026-12-16T09:00:00Z")], {
        timeZone: "UTC",
        locale: "en-GB",
      }),
    ).toHaveLength(1);
  });

  it("is not a client module and imports only @internationalized/date at runtime", () => {
    // Every export of a "use client" module reaches a server component as a client reference, and calling one throws.
    // Jest ignores directives, so the source is read.
    const source = readFileSync(
      join(__dirname, "..", "lib", "change-list-days.ts"),
      "utf8",
    );
    expect(source).not.toMatch(/^\s*["']use client["']/m);
    const runtimeImports = [
      ...source.matchAll(/^\s*import\s+(?!type\s)[^;]*?from\s+["']([^"']+)["']/gm),
    ].map((match) => match[1]);
    expect(runtimeImports).toEqual(["@internationalized/date"]);
  });

  it("puts a moment near midnight on the calendar day of the time zone", () => {
    // 22:30 UTC is 01:30 the next day in Istanbul (UTC+3) and 17:30 the same day in New York (UTC-5).
    const entries = [entry("late", "2026-12-16T22:30:00Z")];

    const istanbul = groupChangesByDay(entries, {
      timeZone: "Europe/Istanbul",
      locale: "en-GB",
    });
    expect(istanbul).toHaveLength(1);
    expect(istanbul[0]).toMatchObject({
      id: "2026-12-17",
      dateTime: "2026-12-17",
      heading: "17 Dec 2026",
    });
    expect(istanbul[0]?.entries[0]?.time).toBe("01:30");

    const newYork = groupChangesByDay(entries, {
      timeZone: "America/New_York",
      locale: "en-GB",
    });
    expect(newYork[0]).toMatchObject({
      id: "2026-12-16",
      dateTime: "2026-12-16",
      heading: "16 Dec 2026",
    });
    expect(newYork[0]?.entries[0]?.time).toBe("17:30");
  });

  it("splits two moments an hour apart across midnight into two days", () => {
    const entries = [
      entry("before", "2026-12-16T20:30:00Z"),
      entry("after", "2026-12-16T21:30:00Z"),
    ];
    // In Istanbul they are 23:30 on the 16th and 00:30 on the 17th; in UTC both are on the 16th.
    expect(
      shape(groupChangesByDay(entries, { timeZone: "Europe/Istanbul" })),
    ).toEqual([
      ["2026-12-17", ["after"]],
      ["2026-12-16", ["before"]],
    ]);
    expect(shape(groupChangesByDay(entries, { timeZone: "UTC" }))).toEqual([
      ["2026-12-16", ["after", "before"]],
    ]);
  });

  it("puts the newest day first and, in a day, the newest entry first", () => {
    const entries = [
      entry("nov-morning", "2026-11-14T08:00:00Z"),
      entry("dec-morning", "2026-12-16T09:31:00Z"),
      entry("dec-afternoon", "2026-12-16T14:12:00Z"),
      entry("nov-evening", "2026-11-14T19:45:00Z"),
      entry("jan", "2027-01-02T10:00:00Z"),
    ];
    expect(shape(groupChangesByDay(entries, { timeZone: "UTC" }))).toEqual([
      ["2027-01-02", ["jan"]],
      ["2026-12-16", ["dec-afternoon", "dec-morning"]],
      ["2026-11-14", ["nov-evening", "nov-morning"]],
    ]);
  });

  it("keeps the given order for entries at the same moment", () => {
    const entries = [
      entry("first", "2026-12-16T14:12:00Z"),
      entry("second", "2026-12-16T14:12:00Z"),
      entry("third", "2026-12-16T14:12:00Z"),
    ];
    expect(shape(groupChangesByDay(entries, { timeZone: "UTC" }))).toEqual([
      ["2026-12-16", ["first", "second", "third"]],
    ]);
  });

  it("orders the days by date where a later moment falls on an earlier day", () => {
    // Sitka took the American date in 1867: its clocks went from about UTC+15 to UTC-9, so 00:30Z was on the 19th and
    // 01:00Z, half an hour later, on the 18th. Sorted by moment alone, the 18th would come first.
    const entries = [
      entry("before-the-change", "1867-10-19T00:30:00Z"),
      entry("after-the-change", "1867-10-19T01:00:00Z"),
    ];
    expect(
      shape(groupChangesByDay(entries, { timeZone: "America/Sitka" })),
    ).toEqual([
      ["1867-10-19", ["before-the-change"]],
      ["1867-10-18", ["after-the-change"]],
    ]);
  });

  it("orders two entries at the same clock time by the moment when clocks go back", () => {
    // New York left daylight time at 02:00 on 1 November 2026, so 01:30 came twice: first EDT (-04:00), then EST.
    const days = groupChangesByDay(
      [
        entry("edt", "2026-11-01T01:30:00-04:00"),
        entry("est", "2026-11-01T01:30:00-05:00"),
      ],
      { timeZone: "America/New_York", locale: "en-GB" },
    );
    expect(shape(days)).toEqual([["2026-11-01", ["est", "edt"]]]);
    expect(days[0]?.entries.map((e) => e.time)).toEqual(["01:30", "01:30"]);
  });

  it("orders by the moment, not by the text, across offsets", () => {
    // 10:00+03:00 is 07:00Z, earlier than 08:00Z although its text sorts later.
    const entries = [
      entry("plus-three", "2026-12-16T10:00:00+03:00"),
      entry("utc", "2026-12-16T08:00:00Z"),
    ];
    expect(shape(groupChangesByDay(entries, { timeZone: "UTC" }))).toEqual([
      ["2026-12-16", ["utc", "plus-three"]],
    ]);
  });

  it("writes the heading and the time for the locale", () => {
    const entries = [entry("a", "2026-12-16T14:12:00Z")];
    const english = groupChangesByDay(entries, {
      timeZone: "UTC",
      locale: "en-GB",
    });
    const turkish = groupChangesByDay(entries, {
      timeZone: "UTC",
      locale: "tr-TR",
    });
    const german = groupChangesByDay(entries, {
      timeZone: "UTC",
      locale: "de-DE",
    });
    expect(english[0]?.heading).toBe("16 Dec 2026");
    expect(turkish[0]?.heading).toBe("16 Ara 2026");
    expect(german[0]?.heading).toBe("16.12.2026");
    expect(turkish[0]?.entries[0]?.time).toBe("14:12");
    // The day's id and machine-readable date do not change with the locale.
    expect(turkish[0]?.id).toBe("2026-12-16");
    expect(german[0]?.dateTime).toBe("2026-12-16");
  });

  it("takes other heading and time formats, and keeps a time it is given", () => {
    const days = groupChangesByDay(
      [
        entry("a", "2026-12-16T14:12:00Z"),
        entry("b", "2026-12-16T09:31:00Z", { time: "half past nine" }),
      ],
      {
        timeZone: "UTC",
        locale: "en-GB",
        headingFormat: { weekday: "long", day: "numeric", month: "long" },
        timeFormat: { hour: "2-digit", minute: "2-digit", second: "2-digit" },
      },
    );
    expect(days[0]?.heading).toBe("Wednesday 16 December");
    expect(days[0]?.entries.map((e) => e.time)).toEqual([
      "14:12:00",
      "half past nine",
    ]);
  });

  it("writes headings and times in the timeZone option, not a zone inside a format", () => {
    // 16:00Z is still the 16th in UTC but 01:00 on the 17th in Tokyo: a format's own zone would show.
    const days = groupChangesByDay([entry("a", "2026-12-16T16:00:00Z")], {
      timeZone: "UTC",
      locale: "en-GB",
      headingFormat: {
        weekday: "long",
        day: "numeric",
        month: "long",
        timeZone: "Asia/Tokyo",
      },
      timeFormat: { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tokyo" },
    });
    expect(shape(days)).toEqual([["2026-12-16", ["a"]]]);
    expect(days[0]?.heading).toBe("Wednesday 16 December");
    expect(days[0]?.entries[0]?.time).toBe("16:00");
  });

  it("gives the time element the parsed instant, a valid HTML value, for every form it takes", () => {
    // Short forms such as `T10Z`, `+03` or a date with `Z` alone are not valid `datetime` values; `toISOString()` always is.
    const days = groupChangesByDay(
      [
        entry("date", new Date(Date.UTC(2026, 11, 16, 14, 12))),
        entry("full", "2026-12-16T13:12:00Z"),
        entry("offset", "2026-12-16T15:12:00+03:00"),
        entry("short-z", "2026-12-16T11Z"),
        entry("short-offset", "2026-12-16T13:00+03"),
        entry("date-z", "2026-12-16Z"),
      ],
      { timeZone: "UTC", locale: "en-GB" },
    );
    expect(days[0]?.entries.map((e) => [e.id, e.dateTime])).toEqual([
      ["date", "2026-12-16T14:12:00.000Z"],
      ["full", "2026-12-16T13:12:00.000Z"],
      ["offset", "2026-12-16T12:12:00.000Z"],
      ["short-z", "2026-12-16T11:00:00.000Z"],
      ["short-offset", "2026-12-16T10:00:00.000Z"],
      ["date-z", "2026-12-16T00:00:00.000Z"],
    ]);
  });

  it("keeps the rest of an entry as it was", () => {
    const source = entry("a", "2026-12-16T14:12:00Z", {
      who: "System",
      action: "created the record",
      tone: "success",
      fields: [{ label: "Status", from: null, to: "Draft" }],
      detail: "plan.pdf",
      summary: "with 1 field filled",
      firstValues: [{ label: "Title", value: "Plan" }],
    });
    const days = groupChangesByDay([source], { timeZone: "UTC", locale: "en-GB" });
    expect(days[0]?.entries[0]).toEqual({
      ...source,
      time: "14:12",
      dateTime: "2026-12-16T14:12:00.000Z",
    });
  });

  it("keeps the badge, the actions and the earlier text of an entry, the same node", () => {
    // Nodes are opaque here: a server page builds elements and passes them through, and grouping must not touch them.
    const badge = { kind: "badge node" } as unknown as ReactNode;
    const actions = { kind: "actions node" } as unknown as ReactNode;
    const earlierText = { kind: "earlier node" } as unknown as ReactNode;
    const source = entry("a", "2026-12-16T14:12:00Z", { badge, actions, earlierText });
    const days = groupChangesByDay([source], { timeZone: "UTC", locale: "en-GB" });
    const grouped = days[0]?.entries[0];
    expect(grouped?.badge).toBe(badge);
    expect(grouped?.actions).toBe(actions);
    expect(grouped?.earlierText).toBe(earlierText);
  });

  it("gives no days for no entries", () => {
    expect(groupChangesByDay([], { timeZone: "UTC" })).toEqual([]);
    expect(groupChangesByDay([])).toEqual([]);
  });

  it("takes an ISO 8601 date-time in each form with Z or an offset", () => {
    const days = groupChangesByDay(
      [
        entry("z", "2026-12-16T14:12:00Z"),
        entry("colon", "2026-12-16T17:11:00+03:00"),
        entry("no-colon", "2026-12-16T17:10:00+0300"),
        entry("hours-only", "2026-12-16T17:09+03"),
        entry("fraction", "2026-12-16T14:08:00.250Z"),
        entry("behind", "2026-12-16T09:07:00-05:00"),
      ],
      { timeZone: "UTC", locale: "en-GB" },
    );
    expect(shape(days)).toEqual([
      ["2026-12-16", ["z", "colon", "no-colon", "hours-only", "fraction", "behind"]],
    ]);
    expect(days[0]?.entries.map((e) => e.time)).toEqual([
      "14:12",
      "14:11",
      "14:10",
      "14:09",
      "14:08",
      "14:07",
    ]);
  });

  it("takes a date-time whose time, or part of it, is left out, as the parser does", () => {
    const days = groupChangesByDay(
      [
        entry("hour", "2026-12-16T10Z"),
        entry("minutes-only", "2026-12-16:30Z"),
        entry("fraction-only", "2026-12-16.5Z"),
        entry("date-z", "2026-12-16Z"),
        entry("date-offset", "2026-12-16+03:00"),
      ],
      { timeZone: "UTC", locale: "en-GB" },
    );
    expect(days.map((day) => [day.id, day.entries.map((e) => e.dateTime)])).toEqual([
      [
        "2026-12-16",
        [
          "2026-12-16T10:00:00.000Z",
          "2026-12-16T00:30:00.000Z",
          "2026-12-16T00:00:00.500Z",
          "2026-12-16T00:00:00.000Z",
        ],
      ],
      // Midnight in +03:00 is 21:00 UTC the day before.
      ["2026-12-15", ["2026-12-15T21:00:00.000Z"]],
    ]);
  });

  it("puts a date with Z alone on the day before for a reader behind UTC", () => {
    // `2026-12-16Z` is midnight UTC, which is 19:00 on the 15th in New York: why the docs ask for a full time.
    const days = groupChangesByDay([entry("a", "2026-12-16Z")], {
      timeZone: "America/New_York",
      locale: "en-GB",
    });
    expect(shape(days)).toEqual([["2026-12-15", ["a"]]]);
    expect(days[0]?.entries[0]?.time).toBe("19:00");
  });

  it("reads day 00 as the last day of the month before, as the parser does", () => {
    // A quirk of `parseAbsolute` (its day minimum is 0), told in the docs. If the parser starts refusing it, this fails
    // and the docs need the row back in the refused column.
    expect(
      shape(groupChangesByDay([entry("a", "2026-12-00T10:00Z")], { timeZone: "UTC" })),
    ).toEqual([["2026-11-30", ["a"]]]);
  });

  it("throws for a moment that is not an ISO date-time with an offset, naming the entry", () => {
    const good = entry("good", "2026-12-16T14:12:00Z");
    for (const bad of [
      // `new Date` takes each of these and puts it on some day.
      "2026-02-30T10:00:00Z", // 30 February
      "12/16/2026",
      "Dec 16 2026",
      "2026/12/16",
      "+002026-12-16",
      "0",
      // No offset: `new Date` reads it in the runtime's zone, which differs between a server and the browser.
      "2026-12-16T10:00:00",
      // A day, not a moment: `new Date` reads it as UTC midnight, the day before behind UTC.
      "2026-12-16",
      "2026-12",
      "not a date",
      "",
      "2026-13-45T10:00:00Z",
      new Date(Number.NaN),
    ]) {
      let thrown: unknown;
      try {
        groupChangesByDay([good, entry("bad", bad)], { timeZone: "UTC" });
      } catch (error) {
        thrown = error;
      }
      expect(thrown).toBeInstanceOf(RangeError);
      expect((thrown as RangeError).message).toBe(
        'groupChangesByDay: the dateTime of entry "bad" is not an ISO 8601 date-time with Z or an offset, or a valid Date',
      );
      // A string's parser error comes along as the cause; an invalid Date has none.
      if (typeof bad === "string") {
        expect((thrown as RangeError).cause).toBeInstanceOf(Error);
      }
    }
  });

  it("throws the same RangeError for a value outside the types, as untyped JSON can bring", () => {
    const good = entry("good", "2026-12-16T14:12:00Z");
    for (const bad of [0, 1765894320000, null, undefined, {}, true]) {
      expect(() =>
        groupChangesByDay(
          [good, entry("bad", bad as unknown as string)],
          { timeZone: "UTC" },
        ),
      ).toThrow(
        new RangeError(
          'groupChangesByDay: the dateTime of entry "bad" is not an ISO 8601 date-time with Z or an offset, or a valid Date',
        ),
      );
    }
  });

  it("throws for an unknown time zone, as Intl does", () => {
    expect(() =>
      groupChangesByDay([entry("a", "2026-12-16T14:12:00Z")], {
        timeZone: "Not/AZone",
      }),
    ).toThrow(RangeError);
  });
});
