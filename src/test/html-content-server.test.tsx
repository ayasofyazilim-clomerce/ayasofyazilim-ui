/**
 * @jest-environment node
 */
import { renderToString } from "react-dom/server";
import {
  HtmlContent,
  sanitizeHtml,
} from "@ayasofyazilim-clomerce/ui/custom/html-content";

// On the server there is no DOM, and DOMPurify can't clean anything: it would
// return its input unchanged. These tests run without a window, as a server
// render does, to show the input never reaches the page there.

const ATTACK =
  '<p>Body</p><img src="x" onerror="alert(1)"><script>alert(1)</script>';

describe("HtmlContent without a DOM", () => {
  it("sanitizeHtml returns nothing rather than the input", () => {
    expect(typeof window).toBe("undefined");
    expect(sanitizeHtml(ATTACK)).toBeUndefined();
  });

  it("renders only the fallback", () => {
    const html = renderToString(
      <HtmlContent html={ATTACK} fallback={<span>Loading</span>} />,
    );
    expect(html).toContain("Loading");
    expect(html).not.toMatch(/<img|onerror|<script|Body/);
  });

  it("renders an empty element without a fallback", () => {
    const html = renderToString(<HtmlContent html={ATTACK} />);
    expect(html).toMatch(
      /^<div data-slot="html-content" data-pending="true"[^>]*><\/div>$/,
    );
  });
});
