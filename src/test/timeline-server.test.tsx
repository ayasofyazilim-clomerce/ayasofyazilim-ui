/**
 * @jest-environment node
 */
import { renderToString } from "react-dom/server";
import {
  Timeline,
  TimelineItem,
  TimelineSeparator,
} from "@ayasofyazilim-clomerce/ui/custom/timeline";

// The items register with the Timeline in a layout effect, which never runs on
// the server. The server markup still carries each item's own state.
describe("Timeline on the server", () => {
  it("renders the items' steps without errors", () => {
    const error = jest.spyOn(console, "error").mockImplementation(() => {});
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
    error.mockRestore();
    expect(html.match(/data-completed="true"/g)).toHaveLength(2);
    expect(html).toContain('data-slot="timeline-separator"');
  });
});
