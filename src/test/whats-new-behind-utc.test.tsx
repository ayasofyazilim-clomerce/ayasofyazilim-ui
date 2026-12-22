/**
 * @time-zone America/New_York
 */
import { render } from "@testing-library/react";
import { WhatsNew } from "@ayasofyazilim-clomerce/ui/custom/whats-new";

// A release's `date` is a calendar day. `new Date("2026-01-01")` is UTC
// midnight, the evening of December 31 in a zone behind UTC, so the day must
// be written in UTC to read as the day the app wrote.

describe("WhatsNew behind UTC", () => {
  it("runs behind UTC", () => {
    expect(new Date(2026, 0, 1).getTimezoneOffset()).toBeGreaterThan(0);
  });

  it("shows a release's day as written", () => {
    render(
      <WhatsNew
        entries={[
          { id: "a", version: "1.1.0", kind: "new", title: "A" },
          { id: "b", version: "1.0.0", kind: "fixed", title: "B" },
        ]}
        releases={[
          { version: "1.1.0", date: "2026-01-01" },
          { version: "1.0.0", date: "2025-12-31" },
        ]}
      />,
    );
    expect(
      [...document.querySelectorAll("time")].map((time) => [
        time.getAttribute("datetime"),
        time.textContent,
      ]),
    ).toEqual([
      ["2026-01-01", "January 1, 2026"],
      ["2025-12-31", "December 31, 2025"],
    ]);
  });
});
