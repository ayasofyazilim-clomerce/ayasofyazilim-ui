/**
 * @jest-environment node
 */
import { renderToString } from "react-dom/server";
import {
  Timeline,
  TimelineItem,
  TimelineSeparator,
} from "@ayasofyazilim-clomerce/ui/custom/timeline";

// The Timeline marks items in a layout effect, which never runs on the server
// (and must not warn there). The server markup still carries each item's own
// state; the separator colour follows when the page hydrates.
describe("Timeline on the server", () => {
  it("renders the items' steps without errors", () => {
    const error = jest.spyOn(console, "error").mockImplementation(() => {});
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    const html = renderToString(
      <Timeline value={2}>
        <TimelineItem step={1}>
          <TimelineSeparator />
        </TimelineItem>
        <TimelineItem step={2} />
        <TimelineItem step={3} />
      </Timeline>,
    );
    expect(error).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
    error.mockRestore();
    warn.mockRestore();
    expect(html.match(/data-completed="true"/g)).toHaveLength(2);
    expect(html).toContain('data-slot="timeline-separator"');
  });
});
