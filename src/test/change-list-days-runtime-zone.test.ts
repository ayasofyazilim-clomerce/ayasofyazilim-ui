/**
 * @time-zone Asia/Tokyo
 */
import { groupChangesByDay } from "@ayasofyazilim-clomerce/ui/lib/change-list-days";

// Without `timeZone` the days are those of the runtime's zone: here Tokyo (UTC+9), where 16:30 UTC is 01:30 the next
// day. On a server that zone is not the reader's, which is why the docs say to pass it there.
describe("groupChangesByDay without a time zone", () => {
  it("uses the runtime's zone", () => {
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe("Asia/Tokyo");
    const days = groupChangesByDay(
      [
        {
          id: "a",
          who: "sam",
          action: "changed a field",
          dateTime: "2026-12-16T16:30:00Z",
        },
      ],
      { locale: "en-GB" },
    );
    expect(days.map((day) => [day.id, day.heading])).toEqual([
      ["2026-12-17", "17 Dec 2026"],
    ]);
    expect(days[0]?.entries[0]?.time).toBe("01:30");
  });

  it("gives the time element the same value as in any other zone", () => {
    // A server in UTC and a browser in Tokyo write the same `datetime` for the usual full form, so it matches at
    // hydration.
    const days = groupChangesByDay(
      [
        {
          id: "a",
          who: "sam",
          action: "changed a field",
          dateTime: "2026-12-16T16:30:00Z",
        },
      ],
      { timeZone: "UTC", locale: "en-GB" },
    );
    expect(days[0]?.entries[0]?.dateTime).toBe("2026-12-16T16:30:00.000Z");
  });
});
