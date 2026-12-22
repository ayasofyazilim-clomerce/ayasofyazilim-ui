import React from "react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  DEFAULT_NOT_FOUND_COMPONENT_LABELS,
  NotFoundComponent,
} from "../custom/not-found-component";

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ children, ...props }: React.ComponentProps<"a">) => (
    <a {...props}>{children}</a>
  ),
}));

describe("NotFoundComponent", () => {
  it("shows the English defaults and a link home", () => {
    render(<NotFoundComponent />);
    expect(
      screen.getByText(DEFAULT_NOT_FOUND_COMPONENT_LABELS.title)
    ).toBeInTheDocument();
    expect(
      screen.getByText(DEFAULT_NOT_FOUND_COMPONENT_LABELS.description)
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go home" })).toHaveAttribute(
      "href",
      "/"
    );
    expect(screen.getByTestId("lucide-search-x")).toBeInTheDocument();
  });

  it("uses the labels, homeHref and icon passed in", () => {
    render(
      <NotFoundComponent
        labels={{
          title: "Kayıt bulunamadı",
          description: undefined,
          goHome: "Ana sayfa",
        }}
        homeHref="/tr"
        icon={<svg data-testid="custom-icon" />}
      />
    );
    expect(screen.getByText("Kayıt bulunamadı")).toBeInTheDocument();
    // A label passed as undefined keeps its default.
    expect(
      screen.getByText(DEFAULT_NOT_FOUND_COMPONENT_LABELS.description)
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ana sayfa" })).toHaveAttribute(
      "href",
      "/tr"
    );
    expect(screen.getByTestId("custom-icon")).toBeInTheDocument();
    expect(screen.queryByTestId("lucide-search-x")).not.toBeInTheDocument();
  });

  it("hides the link with showHomeButton={false}", () => {
    render(<NotFoundComponent showHomeButton={false} />);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  // react-server-components.test.tsx shows it calls no client hook.
  it("is not a client module and renders to HTML", () => {
    const html = renderToStaticMarkup(
      <NotFoundComponent labels={{ title: "Missing" }} />
    );
    expect(html).toContain("Missing");
    const source = readFileSync(
      join(__dirname, "..", "custom", "not-found-component.tsx"),
      "utf8"
    );
    expect(source).not.toMatch(/^\s*["']use client["']/m);
  });
});
