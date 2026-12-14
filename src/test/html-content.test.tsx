import { render, screen } from "@testing-library/react";
import DOMPurify from "dompurify";
import { renderToString } from "react-dom/server";
import {
  HtmlContent,
  htmlContentClassName,
  sanitizeHtml,
} from "@ayasofyazilim-clomerce/ui/custom/html-content";

function contentOf(container: HTMLElement) {
  const content = container.querySelector<HTMLElement>(
    '[data-slot="html-content"]',
  );
  if (!content) throw new Error("no content");
  return content;
}

describe("HtmlContent", () => {
  it("shows the HTML once mounted", () => {
    const { container } = render(
      <HtmlContent html="<h2>Scope</h2><p>Applies to every vessel.</p>" />,
    );
    expect(
      screen.getByRole("heading", { level: 2, name: "Scope" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Applies to every vessel.")).toBeInTheDocument();
    expect(contentOf(container)).not.toHaveAttribute("data-pending");
  });

  it("removes scripts, event handlers and javascript: links", () => {
    const { container } = render(
      <HtmlContent
        html={
          '<p onclick="alert(1)">Text</p><img src="x" onerror="alert(1)">' +
          '<script>alert(1)</script><a href="javascript:alert(1)">Link</a>'
        }
      />,
    );
    const html = contentOf(container).innerHTML;
    expect(html).not.toMatch(/script|onclick|onerror|javascript:/i);
    expect(screen.getByText("Text")).toBeInTheDocument();
    expect(screen.getByText("Link")).not.toHaveAttribute("href");
  });

  it("removes forms, inline styles, classes, ids and SVG", () => {
    const { container } = render(
      <HtmlContent
        html={
          '<p style="position:fixed" class="hidden" id="main">Kept</p>' +
          '<style>body{display:none}</style><form><input name="q"><button>Go</button></form>' +
          '<svg><circle r="4"></circle></svg>'
        }
      />,
    );
    const content = contentOf(container);
    expect(content.querySelector("style, form, input, button, svg")).toBeNull();
    const paragraph = screen.getByText("Kept");
    expect(paragraph).not.toHaveAttribute("style");
    expect(paragraph).not.toHaveAttribute("class");
    expect(paragraph).not.toHaveAttribute("id");
  });

  it("opens links in a new tab, safely, but keeps links within the content", () => {
    render(
      <HtmlContent html='<a href="https://example.com/a">Out</a> <a href="#scope">Within</a>' />,
    );
    const out = screen.getByRole("link", { name: "Out" });
    expect(out).toHaveAttribute("target", "_blank");
    expect(out).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByRole("link", { name: "Within" })).not.toHaveAttribute(
      "target",
    );
  });

  it("keeps links in the page with linksInNewTab false", () => {
    render(
      <HtmlContent
        html='<a href="https://example.com/a">Out</a>'
        linksInNewTab={false}
      />,
    );
    expect(screen.getByRole("link", { name: "Out" })).not.toHaveAttribute(
      "target",
    );
  });

  it("uses the prose styles, merges className, and leaves them out with unstyled", () => {
    const { container, rerender } = render(
      <HtmlContent html="<p>Text</p>" className="max-w-prose" />,
    );
    const content = contentOf(container);
    expect(content.className).toContain("[&_h2]:text-lg");
    expect(content).toHaveClass("max-w-prose");

    rerender(<HtmlContent html="<p>Text</p>" unstyled className="custom" />);
    expect(contentOf(container).className).toBe("custom");
  });

  it("styles with theme tokens only", () => {
    expect(htmlContentClassName).not.toMatch(
      /(?:bg|text|border)-(?:red|blue|green|gray|slate|zinc|neutral|black|white)\b/,
    );
    expect(htmlContentClassName).not.toMatch(/#[0-9a-f]{3,6}\b|rgb\(/i);
  });

  it("shows new HTML when the prop changes", () => {
    const { rerender } = render(<HtmlContent html="<p>First</p>" />);
    rerender(<HtmlContent html="<p>Second</p>" />);
    expect(screen.queryByText("First")).not.toBeInTheDocument();
    expect(screen.getByText("Second")).toBeInTheDocument();
  });

  it("renders the fallback, not the HTML, on the server render", () => {
    const html = renderToString(
      <HtmlContent
        html='<p>Body</p><img src="x" onerror="alert(1)">'
        fallback={<span>Loading</span>}
      />,
    );
    expect(html).toContain("Loading");
    expect(html).toContain('data-pending="true"');
    expect(html).not.toContain("Body");
    expect(html).not.toContain("<img");
  });

  it("passes other props to the element, such as an aria-label", () => {
    render(
      <HtmlContent
        html="<p>Text</p>"
        aria-label="Revision text"
        role="region"
      />,
    );
    expect(
      screen.getByRole("region", { name: "Revision text" }),
    ).toBeInTheDocument();
  });
});

describe("sanitizeHtml", () => {
  it("returns the sanitized HTML in the browser", () => {
    expect(sanitizeHtml('<p onclick="x()">Hi</p><script>x()</script>')).toBe(
      "<p>Hi</p>",
    );
  });

  it("leaves the app's own DOMPurify settings alone", () => {
    sanitizeHtml('<p class="a">Hi</p>');
    expect(DOMPurify.sanitize('<p class="a">Hi</p>')).toBe(
      '<p class="a">Hi</p>',
    );
    expect(
      DOMPurify.sanitize('<a href="https://example.com/a">Out</a>'),
    ).not.toContain("target");
  });
});
