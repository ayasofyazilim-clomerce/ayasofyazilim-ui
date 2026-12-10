import * as React from "react";
import { render } from "@testing-library/react";
import { AnimatedCounter } from "../custom/animated-counter";

function digitRows(container: HTMLElement) {
  return Array.from(
    container.querySelectorAll<HTMLElement>("div.tabular-nums")
  );
}

describe("AnimatedCounter row height", () => {
  it.each([
    [80, "100px"],
    [30, "37.5px"],
    [16, "20px"],
  ])("sizes each digit row from fontSize %i", (fontSize, height) => {
    const { container } = render(
      <AnimatedCounter value={42} fontSize={fontSize} />
    );
    const rows = digitRows(container);
    expect(rows).toHaveLength(2);
    rows.forEach((row) => expect(row.style.height).toBe(height));
  });

  it("moves the reel in steps of the row height", () => {
    const { container } = render(<AnimatedCounter value={4} fontSize={80} />);
    const [ones] = digitRows(container);
    const offsets = Array.from(
      ones?.querySelectorAll<HTMLElement>("span") ?? []
    ).map((span) => span.style.transform);
    // 4 is the current digit, so it sits at 0 and 5 sits one row below.
    expect(offsets[4]).toBe("none");
    expect(offsets[5]).toBe("translateY(100px)");
  });
});

describe("AnimatedCounter accessibility", () => {
  it("hides the 0-9 reel and exposes only the current value", () => {
    const { container } = render(<AnimatedCounter value={42} />);
    const reel = container.querySelector('[aria-hidden="true"]');
    expect(reel).not.toBeNull();
    digitRows(container).forEach((row) => expect(reel).toContainElement(row));

    const srOnly = container.querySelector(".sr-only");
    expect(srOnly).toHaveTextContent(/^42$/);
    expect(reel).not.toContainElement(srOnly as HTMLElement);
  });

  it("reads the leading zeros it shows", () => {
    const { container } = render(<AnimatedCounter value={7} minDigits={3} />);
    expect(container.querySelector(".sr-only")).toHaveTextContent(/^007$/);
  });
});
