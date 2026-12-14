/**
 * @jest-environment node
 */
import { renderToString } from "react-dom/server";
import { RichTextEditor } from "@ayasofyazilim-clomerce/ui/custom/rich-text-editor";

// Next renders client components on the server too, with no window: the
// editor's modules must load there, and the render shows the fallback.
describe("RichTextEditor without a DOM", () => {
  it("renders the fallback", () => {
    expect(typeof window).toBe("undefined");
    const html = renderToString(
      <RichTextEditor
        aria-label="Text"
        name="content"
        defaultValue="<p>Body</p>"
        fallback={<span>Loading</span>}
      />,
    );
    expect(html).toContain('data-pending="true"');
    expect(html).toContain("Loading");
    expect(html).not.toContain("contenteditable");
  });
});
