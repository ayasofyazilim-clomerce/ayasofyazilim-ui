/**
 * @jest-environment node
 */
import { renderToString } from "react-dom/server";
import { WhatsNew } from "@ayasofyazilim-clomerce/ui/custom/whats-new";

// An app renders the list on a server page: the first HTML must already hold
// the entries and the release days.

describe("WhatsNew without a DOM", () => {
  it("renders the versions, the days and the entries", () => {
    expect(typeof window).toBe("undefined");
    const html = renderToString(
      <WhatsNew
        entries={[
          { id: "a", version: "next", kind: "new", title: "Soon on every page." },
          { id: "b", version: "1.0.0", kind: "fixed", title: "Saving works again." },
        ]}
        releases={[{ version: "1.0.0", date: "2026-01-01" }]}
      />,
    );
    expect(html).toContain("Next version");
    expect(html).toContain("Version 1.0.0");
    // HTML attribute names ignore case; React writes `dateTime`.
    expect(html).toMatch(/datetime="2026-01-01"/i);
    expect(html).toContain("January 1, 2026");
    expect(html).toContain("Soon on every page.");
    expect(html).toContain("Saving works again.");
  });
});
