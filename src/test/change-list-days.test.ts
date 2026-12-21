/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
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

  it("is not a client module and imports nothing at runtime", () => {
    // Every export of a "use client" module reaches a server component as a client reference, and calling one throws.
    // Jest ignores directives, so the source is read.
    const source = readFileSync(
      join(__dirname, "..", "lib", "change-list-days.ts"),
      "utf8",
    );
    expect(source).not.toMatch(/^\s*["']use client["']/m);
    expect(source).not.toMatch(/^\s*import\s+(?!type\s)/m);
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
        // A timeZone in a format is overruled by the option.
        headingFormat: {
          weekday: "long",
          day: "numeric",
          month: "long",
          timeZone: "Asia/Tokyo",
        },
        timeFormat: { hour: "2-digit", minute: "2-digit", second: "2-digit" },
      },
    );
    expect(days[0]?.heading).toBe("Wednesday 16 December");
    expect(days[0]?.entries.map((e) => e.time)).toEqual([
      "14:12:00",
      "half past nine",
    ]);
  });

  it("takes a Date, and gives the time element a string", () => {
    const days = groupChangesByDay(
      [
        entry("date", new Date(Date.UTC(2026, 11, 16, 14, 12))),
        entry("text", "2026-12-16T10:00:00+03:00"),
      ],
      { timeZone: "UTC", locale: "en-GB" },
    );
    expect(days[0]?.entries.map((e) => e.dateTime)).toEqual([
      "2026-12-16T14:12:00.000Z",
      // A string is passed on as given.
      "2026-12-16T10:00:00+03:00",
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
      dateTime: "2026-12-16T14:12:00Z",
    });
  });

  it("gives no days for no entries", () => {
    expect(groupChangesByDay([], { timeZone: "UTC" })).toEqual([]);
    expect(groupChangesByDay([])).toEqual([]);
  });

  it("throws for a moment that is not a valid date-time, naming the entry", () => {
    const good = entry("good", "2026-12-16T14:12:00Z");
    for (const bad of [
      "not a date",
      "",
      "2026-13-45T10:00:00Z",
      // A day, not a moment: `Date` would read it as UTC midnight, the day before behind UTC.
      "2026-12-16",
      "2026-12",
      "2026",
      new Date(Number.NaN),
    ]) {
      expect(() =>
        groupChangesByDay([good, entry("bad", bad)], { timeZone: "UTC" }),
      ).toThrow(
        new RangeError(
          'groupChangesByDay: the dateTime of entry "bad" is not a valid date-time',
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
