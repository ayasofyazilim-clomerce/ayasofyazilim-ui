import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import {
  DEFAULT_RICH_TEXT_EDITOR_LABELS,
  RichTextEditor,
} from "@ayasofyazilim-clomerce/ui/custom/rich-text-editor";
import {
  openEditor,
  stubLayout,
} from "./helpers/rich-text-page";

beforeAll(stubLayout);

describe("RichTextEditor", () => {
  it("renders the fallback on the server render", () => {
    const html = renderToString(
      <RichTextEditor aria-label="Text" fallback={<span>Loading</span>} />,
    );
    expect(html).toContain("Loading");
    expect(html).toContain('data-pending="true"');
    expect(html).not.toContain("contenteditable");
  });

  it("shows the text and a named toolbar once mounted", async () => {
    render(
      <RichTextEditor aria-label="Text" defaultValue="<p>Ballast water</p>" />,
    );
    const textbox = await screen.findByRole("textbox", { name: "Text" });
    expect(textbox).toHaveTextContent("Ballast water");
    expect(textbox).toHaveAttribute("aria-multiline", "true");
    const toolbar = screen.getByRole("toolbar", { name: "Formatting" });
    for (const key of [
      "bold",
      "italic",
      "underline",
      "strike",
      "heading2",
      "heading3",
      "bulletList",
      "orderedList",
      "quote",
      "link",
      "removeLink",
      "undo",
      "redo",
    ] as const) {
      expect(toolbar).toContainElement(
        screen.getByRole("button", {
          name: DEFAULT_RICH_TEXT_EDITOR_LABELS[key],
        }),
      );
    }
  });

  it("takes its texts as props", async () => {
    render(
      <RichTextEditor
        aria-label="Text"
        labels={{ toolbar: "Biçim", bold: "Kalın" }}
      />,
    );
    await screen.findByRole("textbox", { name: "Text" });
    expect(screen.getByRole("toolbar", { name: "Biçim" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Kalın" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Italic" })).toBeInTheDocument();
  });

  it("formats the selection from the toolbar and sends the HTML", async () => {
    const page = await openEditor({ defaultValue: "<p>Ballast water</p>" });
    await page.select(["Ballast", 0], ["water", 5]);
    expect(page.pressed("Bold")).toBe("false");
    await page.click("Bold");
    expect(page.onChange).toHaveBeenLastCalledWith(
      "<p><strong>Ballast water</strong></p>",
    );
    expect(page.pressed("Bold")).toBe("true");
  });

  it("puts the HTML in a hidden input for a form, and nothing when empty", async () => {
    const page = await openEditor({ defaultValue: "<p>Ballast water</p>" });
    expect(page.html()).toBe("<p>Ballast water</p>");
    await page.select(["Ballast", 0], ["water", 5]);
    await page.press("{Delete}");
    expect(page.html()).toBe("");
    expect(page.onChange).toHaveBeenLastCalledWith("");
  });

  it("adds a link, with https:// when the address has no scheme", async () => {
    const page = await openEditor({ defaultValue: "<p>Guide</p>" });
    await page.select(["Guide", 0], ["Guide", 5]);
    const link = screen.getByRole("button", { name: "Link" });
    expect(link).toHaveAttribute("aria-expanded", "false");
    expect(link).toHaveAttribute("aria-haspopup", "dialog");
    expect(link).not.toHaveAttribute("aria-pressed");
    await page.click("Link");
    expect(link).toHaveAttribute("aria-expanded", "true");
    await userEvent.type(
      await screen.findByLabelText("Link address"),
      "example.com/guide",
    );
    await page.click("Apply");
    expect(page.onChange).toHaveBeenLastCalledWith(
      '<p><a target="_blank" rel="noopener noreferrer" href="https://example.com/guide">Guide</a></p>',
    );
  });

  it("changes the whole link under the cursor and keeps its other attributes", async () => {
    const page = await openEditor({
      defaultValue: '<p>a <a href="https://a.com" title="t">li<b>nk</b></a></p>',
    });
    await page.select(["li", 1]);
    await page.click("Link");
    const address = await screen.findByLabelText("Link address");
    expect(address).toHaveValue("https://a.com");
    await userEvent.clear(address);
    await userEvent.type(address, "mailto:a@b.com{Enter}");
    expect(page.onChange).toHaveBeenLastCalledWith(
      '<p>a <a target="_blank" rel="noopener noreferrer" href="mailto:a@b.com" title="t">li<strong>nk</strong></a></p>',
    );
  });

  it("refuses a javascript: link", async () => {
    const page = await openEditor({ defaultValue: "<p>Guide</p>" });
    await page.select(["Guide", 0], ["Guide", 5]);
    await page.click("Link");
    const address = await screen.findByLabelText("Link address");
    await userEvent.type(address, "javascript:alert(1)");
    await page.click("Apply");
    expect(
      screen.getByText(DEFAULT_RICH_TEXT_EDITOR_LABELS.invalidLink),
    ).toBeInTheDocument();
    expect(address).toHaveAttribute("aria-invalid", "true");
    expect(page.onChange).not.toHaveBeenCalled();
  });

  it("drops javascript: links and images from the HTML it is given", async () => {
    const page = await openEditor({
      defaultValue:
        '<p><a href="javascript:alert(1)">Bad</a></p><p><img src="x.png"></p>',
    });
    // The form posts what the editor keeps, not the HTML it was given.
    expect(page.html()).toBe("<p>Bad</p><p></p>");
  });

  it("keeps the text read-only when disabled", async () => {
    render(
      <RichTextEditor aria-label="Text" defaultValue="<p>Text</p>" disabled />,
    );
    const textbox = await screen.findByRole("textbox", { name: "Text" });
    expect(textbox).toHaveAttribute("contenteditable", "false");
    expect(textbox).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("button", { name: "Bold" })).toBeDisabled();
  });

  it("follows a new value without sending it back", async () => {
    const page = await openEditor({ value: "<p>First</p>" });
    await page.setProps({ value: '<p>Second</p><p><img src="x.png"></p>' });
    expect(page.area).toHaveTextContent("Second");
    expect(page.onChange).not.toHaveBeenCalled();
    // The form posts what the editor shows, without the image it dropped.
    expect(page.html()).toBe("<p>Second</p><p></p>");
  });

  it("is named by aria-labelledby", async () => {
    render(
      <>
        <span id="content-label">Section text</span>
        <RichTextEditor aria-labelledby="content-label" />
      </>,
    );
    expect(
      await screen.findByRole("textbox", { name: "Section text" }),
    ).toBeInTheDocument();
  });

  it("offers Link only with selected text or in a link", async () => {
    const page = await openEditor({
      defaultValue: '<p>Plain <a href="https://example.com">linked</a></p>',
    });
    await page.select(["Plain", 2]);
    expect(page.enabled("Link")).toBe(false);
    await page.select(["linked", 3]);
    expect(page.enabled("Link")).toBe(true);
    await page.select(["Plain", 0], ["Plain", 3]);
    expect(page.enabled("Link")).toBe(true);
  });

  it("passes id, description and invalid state to the editable area", async () => {
    render(
      <RichTextEditor
        aria-label="Text"
        id="content"
        aria-describedby="content-help"
        aria-invalid
      />,
    );
    const textbox = await screen.findByRole("textbox", { name: "Text" });
    expect(textbox).toHaveAttribute("id", "content");
    expect(textbox).toHaveAttribute("aria-describedby", "content-help");
    expect(textbox).toHaveAttribute("aria-invalid", "true");
  });
});
