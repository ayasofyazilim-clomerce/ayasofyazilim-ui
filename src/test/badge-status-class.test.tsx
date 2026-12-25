import React from "react";
import { render, screen } from "@testing-library/react";
import { Badge } from "../components/badge";

/**
 * The status variants draw colours of their own names (`bg-badge-*`), which a
 * filled sidebar re-points. An app's class still replaces them.
 */
describe.each(["destructive", "warning", "success", "info"] as const)(
  "Badge %s",
  (variant) => {
    it("draws the status colours a surface can re-point", () => {
      render(<Badge variant={variant}>3</Badge>);
      expect(screen.getByText("3")).toHaveClass(
        `bg-badge-${variant}`,
        `border-badge-${variant}-line`,
        `text-badge-${variant}-text`,
        `dark:bg-badge-${variant}-strong`,
        `dark:border-badge-${variant}-line-strong`,
        `[a&]:hover:bg-badge-${variant}-strong`,
        // The size's own text class is not mistaken for a colour.
        "text-xs"
      );
    });

    it("lets an app's classes replace the fill, the border and the text", () => {
      render(
        <Badge
          variant={variant}
          className="border-transparent bg-primary text-white"
        >
          3
        </Badge>
      );
      const badge = screen.getByText("3");
      expect(badge).toHaveClass("border-transparent", "bg-primary", "text-white");
      expect(badge).not.toHaveClass(`bg-badge-${variant}`);
      expect(badge).not.toHaveClass(`border-badge-${variant}-line`);
      expect(badge).not.toHaveClass(`text-badge-${variant}-text`);
    });
  }
);
