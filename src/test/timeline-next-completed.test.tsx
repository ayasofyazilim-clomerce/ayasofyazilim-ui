import * as React from "react";
import { act, render } from "@testing-library/react";
import {
  Timeline,
  TimelineIndicator,
  TimelineItem,
  TimelineSeparator,
  TimelineTitle,
} from "@ayasofyazilim-clomerce/ui/custom/timeline";

/*
 * An item's separator turns primary once the element right after the item is
 * completed. The item used to find that out with a `:has()` selector, which
 * made every app that compiles ui's classes restyle whole subtrees on
 * unrelated DOM changes. The Timeline now marks the item with
 * `data-next-completed`, read from the page as the selector did. Changes after
 * the first render reach the page through a MutationObserver (a microtask,
 * before the next paint), so the tests update inside an async `act`.
 */

const items = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('[data-slot="timeline-item"]'));
const marked = (container: HTMLElement) =>
  items(container).map((el) => el.hasAttribute("data-next-completed"));
const update = (fn: () => void) =>
  act(async () => {
    fn();
  });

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

  it("reads the next item's step instead of guessing step + 1", async () => {
    // At step 2, step 3 is not completed, so step 1's separator stays muted.
    const { container, rerender } = render(
      <Steps value={2} steps={[1, 3, 5]} />,
    );
    expect(marked(container)).toEqual([false, false, false]);
    await update(() => rerender(<Steps value={3} steps={[1, 3, 5]} />));
    expect(marked(container)).toEqual([true, false, false]);
  });

  it("follows the order of the items on the page", () => {
    const { container } = render(<Steps value={2} steps={[3, 2, 1]} />);
    expect(marked(container)).toEqual([true, true, false]);
  });

  it("moves with the active step", async () => {
    const { container, rerender } = render(
      <Steps value={1} steps={[1, 2, 3]} />,
    );
    expect(marked(container)).toEqual([false, false, false]);
    await update(() => rerender(<Steps value={3} steps={[1, 2, 3]} />));
    expect(marked(container)).toEqual([true, true, false]);
    await update(() => rerender(<Steps value={1} steps={[1, 2, 3]} />));
    expect(marked(container)).toEqual([false, false, false]);
  });

  it("follows items that are reordered, removed or added", async () => {
    const { container, rerender } = render(
      <Steps value={2} steps={[1, 2, 3]} />,
    );
    await update(() => rerender(<Steps value={2} steps={[2, 1, 3]} />));
    expect(marked(container)).toEqual([true, false, false]);
    await update(() => rerender(<Steps value={2} steps={[1, 3]} />));
    expect(marked(container)).toEqual([false, false]);
    await update(() => rerender(<Steps value={2} steps={[1, 4, 2]} />));
    expect(marked(container)).toEqual([false, true, false]);
  });

  it("follows memoised items that move without rendering again", async () => {
    const Item = React.memo(function Item({ step }: { step: number }) {
      return (
        <TimelineItem step={step}>
          <TimelineSeparator />
        </TimelineItem>
      );
    });
    const { container, rerender } = render(
      <Timeline value={2}>
        {[1, 2, 3].map((s) => (
          <Item key={s} step={s} />
        ))}
      </Timeline>,
    );
    expect(marked(container)).toEqual([true, false, false]);
    await update(() =>
      rerender(
        <Timeline value={2}>
          {[2, 1, 3].map((s) => (
            <Item key={s} step={s} />
          ))}
        </Timeline>,
      ),
    );
    expect(marked(container)).toEqual([true, false, false]);
  });

  it("follows a wrapper that reorders the items it was given", async () => {
    let reverse: () => void = () => {};
    function Reversible({ children }: { children: React.ReactElement[] }) {
      const [reversed, setReversed] = React.useState(false);
      reverse = () => setReversed(true);
      return <>{reversed ? [...children].reverse() : children}</>;
    }
    const { container } = render(
      <Timeline value={2}>
        <Reversible>
          {[1, 2, 3].map((s) => (
            <TimelineItem key={s} step={s} />
          ))}
        </Reversible>
      </Timeline>,
    );
    expect(marked(container)).toEqual([true, false, false]);
    await update(() => reverse());
    // Page order is now 3, 2, 1.
    expect(marked(container)).toEqual([true, true, false]);
  });

  it("follows an element that puts itself between two items", async () => {
    let show: () => void = () => {};
    function Divider() {
      const [shown, setShown] = React.useState(false);
      show = () => setShown(true);
      return shown ? <div /> : null;
    }
    const { container } = render(
      <Timeline value={2}>
        <TimelineItem step={1} />
        <Divider />
        <TimelineItem step={2} />
      </Timeline>,
    );
    expect(marked(container)).toEqual([true, false]);
    await update(() => show());
    expect(marked(container)).toEqual([false, false]);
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

  it("honours a data-completed the caller sets, as the selector did", () => {
    const { container } = render(
      <Timeline value={1}>
        <TimelineItem step={1} />
        <TimelineItem step={2} data-completed="true" />
      </Timeline>,
    );
    expect(marked(container)).toEqual([true, false]);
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

  it("reads the items again only when they can have moved", async () => {
    let add: () => void = () => {};
    function LiveContent() {
      const [lines, setLines] = React.useState<number[]>([]);
      add = () => setLines((l) => [...l, l.length]);
      return (
        <div>
          {lines.map((l) => (
            <span key={l}>{l}</span>
          ))}
        </div>
      );
    }
    const { container, rerender } = render(
      <Timeline value={2}>
        <TimelineItem key={1} step={1}>
          <LiveContent />
        </TimelineItem>
        <TimelineItem key={2} step={2} />
      </Timeline>,
    );
    const reads = jest.spyOn(Element.prototype, "querySelectorAll");
    const itemReads = () =>
      reads.mock.calls.filter(([s]) => String(s).includes("timeline-item"))
        .length;
    for (let i = 0; i < 20; i++) await update(() => add());
    expect(itemReads()).toBe(0);
    await update(() =>
      rerender(
        <Timeline value={2}>
          <TimelineItem key={2} step={2} />
          <TimelineItem key={1} step={1}>
            <LiveContent />
          </TimelineItem>
        </Timeline>,
      ),
    );
    expect(itemReads()).toBeGreaterThan(0);
    reads.mockRestore();
    // Step 2 now comes first, and step 1 after it is completed.
    expect(marked(container)).toEqual([true, false]);
  });

  it("colours the separator from the item's own attribute, with no :has()", () => {
    const { container } = render(<Steps value={2} steps={[1, 2]} />);
    // Built here rather than written out: globals.css's `@source` scans the
    // tests too, and the guard checks that timeline.tsx itself compiles to it.
    const separatorClass = [
      "data-next-completed",
      "**",
      "data-[slot=timeline-separator]",
      "bg-primary",
    ].join(":");
    expect(items(container)[0]?.getAttribute("class")).toContain(
      separatorClass,
    );
    for (const el of Array.from(container.querySelectorAll("[class]"))) {
      expect(el.getAttribute("class")).not.toMatch(/has-\[/);
    }
  });
});

describe("Timeline ref", () => {
  it("hands the timeline's element to an object ref", () => {
    const ref = React.createRef<HTMLDivElement>();
    const { container } = render(
      <Timeline ref={ref} value={2}>
        <TimelineItem step={1} />
        <TimelineItem step={2} />
      </Timeline>,
    );
    expect(ref.current).toBe(container.querySelector('[data-slot="timeline"]'));
    // The Timeline still finds its own element.
    expect(marked(container)).toEqual([true, false]);
  });

  it("calls a callback ref with the element, then with null", () => {
    const calls: (HTMLDivElement | null)[] = [];
    const { unmount } = render(<Timeline ref={(el) => void calls.push(el)} />);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toHaveAttribute("data-slot", "timeline");
    unmount();
    expect(calls).toEqual([expect.any(HTMLDivElement), null]);
  });

  it("runs a callback ref's cleanup instead of calling it with null", () => {
    const calls: string[] = [];
    const { unmount } = render(
      <Timeline
        ref={(el) => {
          calls.push(el ? "attach" : "null");
          return () => void calls.push("cleanup");
        }}
      />,
    );
    unmount();
    expect(calls).toEqual(["attach", "cleanup"]);
  });
});
