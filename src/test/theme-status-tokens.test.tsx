import { render } from "@testing-library/react";
import { Alert } from "@ayasofyazilim-clomerce/ui/components/alert";
import { Badge } from "@ayasofyazilim-clomerce/ui/components/badge";
import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import { BooleanOptions } from "@ayasofyazilim-clomerce/ui/custom/tanstack-table/utils/faceted-boolean-options";

const cls = (el: Element | null) => el?.getAttribute("class") ?? "";

describe("status colours follow the theme tokens", () => {
  it.each([
    ["success", "success"],
    ["information", "info"],
    ["warning", "warning"],
  ] as const)("Alert %s uses the %s token", (variant, token) => {
    const { getByRole } = render(<Alert variant={variant} />);
    const c = cls(getByRole("alert"));
    expect(c).toContain(`text-${token}`);
    expect(c).toContain(`border-${token}/50`);
    expect(c).not.toMatch(/(green|blue|amber)-/);
  });

  it("Button constructive uses success tokens", () => {
    const { getByRole } = render(<Button variant="constructive" />);
    const c = cls(getByRole("button"));
    expect(c).toContain("bg-success");
    expect(c).toContain("text-success-foreground");
    expect(c).not.toMatch(/green-/);
  });

  it("Button constructive-outline uses success tokens", () => {
    const { getByRole } = render(<Button variant="constructive-outline" />);
    const c = cls(getByRole("button"));
    expect(c).toContain("border-success");
    expect(c).toContain("text-success");
    expect(c).not.toMatch(/green-/);
  });

  it("Button destructive uses the destructive foreground", () => {
    const { getByRole } = render(<Button variant="destructive" />);
    const c = cls(getByRole("button"));
    expect(c).toContain("text-destructive-foreground");
    expect(c).not.toContain("text-white");
  });

  it.each([
    ["success", "success", /green-/],
    ["warning", "warning", /amber-/],
    ["info", "info", /blue-/],
    ["destructive", "destructive", /red-/],
  ] as const)("Badge %s uses the %s token", (variant, token, palette) => {
    const { getByText } = render(<Badge variant={variant}>x</Badge>);
    const c = cls(getByText("x"));
    // globals.css draws these from the token (globals-css-compile.test.ts).
    expect(c).toContain(`bg-badge-${token}`);
    expect(c).toContain(`text-badge-${token}-text`);
    expect(c).toContain(`border-badge-${token}-line`);
    expect(c).not.toMatch(palette);
  });

  it("Badge purple keeps its data-category palette", () => {
    const { getByText } = render(<Badge variant="purple">x</Badge>);
    expect(cls(getByText("x"))).toContain("purple-");
  });

  it("BooleanOptions icons use tokens", () => {
    const [yes, no] = BooleanOptions.options;
    expect(yes?.iconClassName).toBe("text-success");
    expect(no?.iconClassName).toBe("text-destructive");
  });
});
