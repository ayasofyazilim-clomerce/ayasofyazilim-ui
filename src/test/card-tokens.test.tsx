import { render } from "@testing-library/react";

import { Card } from "../components/card";

const SHADOW = "shadow-(--card-shadow)";
const BORDER = "border-(length:--card-border-width)";

function card(className?: string) {
  const { container } = render(<Card className={className} />);
  return container.firstElementChild as HTMLElement;
}

describe("Card: the theme's shadow and border", () => {
  it("draws its shadow and border width from the theme's tokens", () => {
    const element = card();
    expect(element).toHaveClass(SHADOW, BORDER);
    expect(element).not.toHaveClass("shadow-sm");
    expect(element).not.toHaveClass("border");
  });

  it("lets a className replace the shadow and the border width", () => {
    for (const shadow of ["shadow-none", "shadow-md"]) {
      const element = card(shadow);
      expect(element).toHaveClass(shadow);
      expect(element).not.toHaveClass(SHADOW);
    }
    for (const width of ["border-0", "border-2"]) {
      const element = card(width);
      expect(element).toHaveClass(width);
      expect(element).not.toHaveClass(BORDER);
    }
  });

  it("keeps the tokens next to a print override, a ring and a border colour", () => {
    // Tailwind writes the token shadow through --tw-shadow, so a ring still composes with it.
    const element = card(
      "print:shadow-none print:border-0 ring-1 border-destructive",
    );
    expect(element).toHaveClass(
      SHADOW,
      BORDER,
      "print:shadow-none",
      "print:border-0",
      "ring-1",
      "border-destructive",
    );
  });
});
