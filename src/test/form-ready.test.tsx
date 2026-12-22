import React from "react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen } from "@testing-library/react";
import { FormReadyComponent } from "../custom/form-ready";

const content = {
  icon: <svg data-testid="missing-icon" />,
  title: "There are no scopes yet",
  message: "Create a scope before you create an application.",
  action: <a href="/scopes/new">New scope</a>,
};

function Form({ onSubmit = () => {} }: { onSubmit?: () => void }) {
  return (
    <form
      aria-label="Application"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <label>
        Name
        <input name="name" />
      </label>
      <button type="submit">Save</button>
    </form>
  );
}

describe("FormReadyComponent", () => {
  it("renders only the children while not active", () => {
    const { container } = render(
      <FormReadyComponent active={false} content={content}>
        <Form />
      </FormReadyComponent>
    );
    expect(screen.getByRole("textbox", { name: "Name" })).toBeInTheDocument();
    expect(screen.queryByText(content.title)).not.toBeInTheDocument();
    expect(
      container.querySelector("[data-slot='form-ready']")
    ).not.toBeInTheDocument();
  });

  it("renders only the children when active without content", () => {
    render(
      <FormReadyComponent active content={null}>
        <Form />
      </FormReadyComponent>
    );
    expect(screen.getByRole("textbox", { name: "Name" })).toBeInTheDocument();
  });

  it("covers the children with the icon, title, message and action while active", () => {
    render(
      <FormReadyComponent active content={content}>
        <Form />
      </FormReadyComponent>
    );
    expect(
      screen.getByRole("heading", { name: content.title })
    ).toBeInTheDocument();
    expect(screen.getByText(content.message)).toBeInTheDocument();
    expect(screen.getByTestId("missing-icon")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "New scope" })).toHaveAttribute(
      "href",
      "/scopes/new"
    );
  });

  it("keeps the covered children out of reach: inert and out of the accessibility tree", () => {
    render(
      <FormReadyComponent active content={content}>
        <Form />
      </FormReadyComponent>
    );
    const input = screen.getByRole("textbox", { hidden: true, name: "Name" });
    const covered = input.closest("[inert]");
    expect(covered).not.toBeNull();
    expect(covered).toHaveAttribute("aria-hidden", "true");
    expect(
      screen.queryByRole("textbox", { name: "Name" })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Save" })
    ).not.toBeInTheDocument();
    // The message and its action stay reachable.
    expect(screen.getByRole("link", { name: "New scope" })).toBeVisible();
  });

  it("uses theme tokens, not fixed colours, in both variants", () => {
    for (const variant of ["default", "compact"] as const) {
      const { container, unmount } = render(
        <FormReadyComponent active content={content} variant={variant}>
          <Form />
        </FormReadyComponent>
      );
      const html = container.innerHTML;
      expect(html).toContain("bg-background/");
      expect(html).toContain("text-foreground");
      expect(html).toContain("text-muted-foreground");
      expect(html).not.toMatch(/\b(bg|text)-(white|black|gray|slate)\b/);
      expect(html).not.toMatch(/\b(bg|text)-(gray|slate)-\d+/);
      unmount();
    }
  });

  // react-server-components.test.tsx shows it calls no client hook.
  it("is not a client module", () => {
    const source = readFileSync(
      join(__dirname, "..", "custom", "form-ready.tsx"),
      "utf8"
    );
    expect(source).not.toMatch(/^\s*["']use client["']/m);
  });
});
