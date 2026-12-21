import { render } from "@testing-library/react";
import {
  Timeline,
  TimelineIndicator,
  TimelineItem,
  TimelineSeparator,
  TimelineTitle,
} from "@ayasofyazilim-clomerce/ui/custom/timeline";

/*
 * An item's separator turns primary once the item after it is completed. The
 * item used to find that out with `:has(+ [data-completed])`, which made every
 * app that compiles ui's classes restyle whole subtrees on unrelated DOM
 * changes. The item now marks itself with `data-next-completed`.
 */

const items = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('[data-slot="timeline-item"]'));
const marked = (container: HTMLElement) =>
  items(container).map((el) => el.hasAttribute("data-next-completed"));

function Steps({ value, steps }: { value: number; steps: number[] }) {
  return (
    <Timeline value={value}>
      {steps.map((step) => (
        <TimelineItem key={step} step={step}>
          <TimelineIndicator />
          <TimelineSeparator />
          <TimelineTitle>Step {step}</TimelineTitle>
        </TimelineItem>
      ))}
    </Timeline>
  );
}

describe("Timeline separator colour without :has()", () => {
  it("marks the item whose next item is completed", () => {
    const { container } = render(<Steps value={2} steps={[1, 2, 3]} />);
    expect(marked(container)).toEqual([true, false, false]);
  });

  it("reads the next item's step instead of guessing step + 1", () => {
    // At step 2, step 3 is not completed, so step 1's separator stays muted.
    const { container, rerender } = render(
      <Steps value={2} steps={[1, 3, 5]} />,
    );
    expect(marked(container)).toEqual([false, false, false]);
    rerender(<Steps value={3} steps={[1, 3, 5]} />);
    expect(marked(container)).toEqual([true, false, false]);
  });

  it("follows the order of the items on the page", () => {
    const { container } = render(<Steps value={2} steps={[3, 2, 1]} />);
    expect(marked(container)).toEqual([true, true, false]);
  });

  it("moves with the active step", () => {
    const { container, rerender } = render(
      <Steps value={1} steps={[1, 2, 3]} />,
    );
    expect(marked(container)).toEqual([false, false, false]);
    rerender(<Steps value={3} steps={[1, 2, 3]} />);
    expect(marked(container)).toEqual([true, true, false]);
  });

  it("follows items that are reordered, removed or added", () => {
    const { container, rerender } = render(
      <Steps value={2} steps={[1, 2, 3]} />,
    );
    rerender(<Steps value={2} steps={[2, 1, 3]} />);
    expect(marked(container)).toEqual([true, false, false]);
    rerender(<Steps value={2} steps={[1, 3]} />);
    expect(marked(container)).toEqual([false, false]);
    rerender(<Steps value={2} steps={[1, 4, 2]} />);
    expect(marked(container)).toEqual([false, true, false]);
  });

  it("finds items that the caller's own components render", () => {
    function MyStep({ step }: { step: number }) {
      return (
        <TimelineItem step={step}>
          <TimelineSeparator />
        </TimelineItem>
      );
    }
    const { container } = render(
      <Timeline value={2}>
        <MyStep step={1} />
        <MyStep step={2} />
      </Timeline>,
    );
    expect(marked(container)).toEqual([true, false]);
  });

  it("looks only at the very next element, as the sibling selector did", () => {
    const { container } = render(
      <Timeline value={3}>
        <TimelineItem step={1} />
        <div />
        <TimelineItem step={2} />
        <TimelineItem step={3} />
      </Timeline>,
    );
    expect(marked(container)).toEqual([false, true, false]);
  });

  it("leaves a feed without steps unmarked", () => {
    const { container } = render(
      <Timeline value={99}>
        <TimelineItem />
        <TimelineItem />
      </Timeline>,
    );
    expect(marked(container)).toEqual([false, false]);
  });

  it("keeps a nested timeline's items apart from the outer ones", () => {
    const { container } = render(
      <Timeline value={1}>
        <TimelineItem step={1}>
          <Timeline value={5}>
            <TimelineItem step={1} />
            <TimelineItem step={2} />
          </Timeline>
        </TimelineItem>
        <TimelineItem step={2} />
      </Timeline>,
    );
    // Document order: outer 1, inner 1, inner 2, outer 2.
    expect(marked(container)).toEqual([false, true, false, false]);
  });

  it("colours the separator from the item's own attribute, with no :has()", () => {
    const { container } = render(<Steps value={2} steps={[1, 2]} />);
    expect(items(container)[0]?.getAttribute("class")).toContain(
      "data-next-completed:**:data-[slot=timeline-separator]:bg-primary",
    );
    for (const el of Array.from(container.querySelectorAll("[class]"))) {
      expect(el.getAttribute("class")).not.toMatch(/has-\[/);
    }
  });
});

describe("TimelineItem ref", () => {
  it("hands the item's element to an object ref and a callback ref", () => {
    const objectRef = { current: null as HTMLDivElement | null };
    let fromCallback: HTMLDivElement | null = null;
    const { container } = render(
      <Timeline value={2}>
        <TimelineItem ref={objectRef} step={1} />
        <TimelineItem
          ref={(el) => {
            fromCallback = el;
          }}
          step={2}
        />
      </Timeline>,
    );
    const [first, second] = items(container);
    expect(objectRef.current).toBe(first);
    expect(fromCallback).toBe(second);
    // The item still finds its own element to register.
    expect(marked(container)).toEqual([true, false]);
  });
});
