import { render } from "@testing-library/react";
import {
  Timeline,
  TimelineGroup,
  TimelineGroupTitle,
  TimelineIndicator,
  TimelineItem,
  TimelineSeparator,
  TimelineTitle,
} from "@ayasofyazilim-clomerce/ui/custom/timeline";

const cls = (el: Element | null) => el?.getAttribute("class") ?? "";
const slot = (container: HTMLElement, name: string) =>
  container.querySelector(`[data-slot="${name}"]`);

describe("Timeline tones, sizes and groups", () => {
  it("keeps the ring indicator and its step state without a tone", () => {
    const { container } = render(
      <Timeline value={1}>
        <TimelineItem step={1}>
          <TimelineIndicator />
          <TimelineSeparator />
          <TimelineTitle>One</TimelineTitle>
        </TimelineItem>
      </Timeline>,
    );
    const indicator = cls(slot(container, "timeline-indicator"));
    expect(indicator).toContain("size-4");
    expect(indicator).toContain("border-primary/20");
    expect(indicator).toContain(
      "group-data-completed/timeline-item:border-primary",
    );
    expect(slot(container, "timeline-indicator")).not.toHaveAttribute(
      "data-tone",
    );
    expect(slot(container, "timeline-item")).toHaveAttribute(
      "data-completed",
      "true",
    );
    expect(slot(container, "timeline")).toHaveAttribute(
      "data-indicator-size",
      "sm",
    );
  });

  it.each([
    ["success", "bg-success", "text-success-foreground"],
    ["info", "bg-info", "text-info-foreground"],
    ["warning", "bg-warning", "text-warning-foreground"],
    ["destructive", "bg-destructive", "text-destructive-foreground"],
    ["primary", "bg-primary", "text-primary-foreground"],
    ["muted", "bg-muted", "text-muted-foreground"],
  ] as const)(
    "fills the indicator with the %s tokens",
    (tone, background, foreground) => {
      const { container } = render(
        <Timeline>
          <TimelineItem>
            <TimelineIndicator tone={tone}>
              <svg data-testid="icon" />
            </TimelineIndicator>
          </TimelineItem>
        </Timeline>,
      );
      const el = slot(container, "timeline-indicator");
      const c = cls(el);
      expect(c).toContain(background);
      expect(c).toContain(foreground);
      expect(c).toContain("border-transparent");
      // The ring colours give way to the fill, completed or not.
      expect(c).not.toContain("border-primary/20");
      expect(c).not.toContain(
        "group-data-completed/timeline-item:border-primary",
      );
      // Theme tokens only, no palette colours.
      expect(c).not.toMatch(/(green|blue|amber|red|yellow)-\d/);
      expect(el).toHaveAttribute("data-tone", tone);
      expect(el).toHaveAttribute("aria-hidden", "true");
      expect(el?.querySelector('[data-testid="icon"]')).not.toBeNull();
    },
  );

  it("leaves an item without a step uncompleted", () => {
    const { container } = render(
      <Timeline value={99}>
        <TimelineItem>
          <TimelineTitle>No step</TimelineTitle>
        </TimelineItem>
      </Timeline>,
    );
    expect(slot(container, "timeline-item")).not.toHaveAttribute(
      "data-completed",
    );
  });

  it("moves the item, indicator and separator together at the large size", () => {
    const { container } = render(
      <Timeline indicatorSize="lg">
        <TimelineItem>
          <TimelineIndicator tone="info" />
          <TimelineSeparator />
        </TimelineItem>
      </Timeline>,
    );
    expect(slot(container, "timeline")).toHaveAttribute(
      "data-indicator-size",
      "lg",
    );
    const lg = "group-data-[indicator-size=lg]/timeline:";
    const vertical = "group-data-[orientation=vertical]/timeline:";
    expect(cls(slot(container, "timeline-item"))).toContain(
      `${vertical}${lg}ms-10`,
    );
    const indicator = cls(slot(container, "timeline-indicator"));
    expect(indicator).toContain(`${lg}size-6`);
    expect(indicator).toContain(`${vertical}${lg}-left-7`);
    expect(indicator).toContain(`${lg}[&>svg]:size-3.5`);
    const separator = cls(slot(container, "timeline-separator"));
    expect(separator).toContain(`${vertical}${lg}-left-7`);
    expect(separator).toContain(`${vertical}${lg}translate-y-6.5`);
    expect(separator).toContain(
      `${vertical}${lg}h-[calc(100%-1.5rem-0.25rem)]`,
    );
  });

  it("titles a group with a heading that carries its date", () => {
    const { container, getByRole } = render(
      <TimelineGroup aria-label="Changes">
        <TimelineGroupTitle dateTime="2026-03-01">
          1 March 2026
        </TimelineGroupTitle>
        <Timeline>
          <TimelineItem>
            <TimelineTitle>One</TimelineTitle>
          </TimelineItem>
        </Timeline>
      </TimelineGroup>,
    );
    const group = slot(container, "timeline-group");
    expect(group?.tagName).toBe("SECTION");
    const heading = getByRole("heading", { level: 2, name: "1 March 2026" });
    const time = heading.querySelector("time");
    expect(time).toHaveAttribute("dateTime", "2026-03-01");
    expect(time).toHaveTextContent("1 March 2026");
  });

  it("renders the caller's element for the group title with asChild", () => {
    const { getByRole } = render(
      <TimelineGroupTitle asChild dateTime="2026-03-01">
        <h3>Week 9</h3>
      </TimelineGroupTitle>,
    );
    const heading = getByRole("heading", { level: 3, name: "Week 9" });
    expect(heading).toHaveAttribute("data-slot", "timeline-group-title");
    expect(heading.querySelector("time")).toBeNull();
  });
});
