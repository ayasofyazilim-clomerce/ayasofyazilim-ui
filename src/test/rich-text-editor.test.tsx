import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Editor } from "@tiptap/react";
import { renderToString } from "react-dom/server";
import {
  DEFAULT_RICH_TEXT_EDITOR_LABELS,
  RichTextEditor,
} from "@ayasofyazilim-clomerce/ui/custom/rich-text-editor";

// ProseMirror measures the selection, which jsdom doesn't lay out.
beforeAll(() => {
  const rect = {
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: 0,
    height: 0,
    toJSON: () => ({}),
  } as DOMRect;
  Range.prototype.getBoundingClientRect = () => rect;
  Range.prototype.getClientRects = () =>
    ({
      length: 0,
      item: () => null,
      [Symbol.iterator]: [][Symbol.iterator],
    }) as unknown as DOMRectList;
  document.elementFromPoint = () => null;
});

/** The TipTap editor behind the editable area (TipTap puts it on its element). */
async function editorOf(name = "Text") {
  const textbox = await screen.findByRole("textbox", { name });
  return {
    textbox,
    editor: (textbox as HTMLElement & { editor: Editor }).editor,
  };
}

async function selectAll(name?: string) {
  const { editor } = await editorOf(name);
  act(() => {
    editor.commands.selectAll();
  });
}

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
    const { textbox } = await editorOf();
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
    await editorOf();
    expect(screen.getByRole("toolbar", { name: "Biçim" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Kalın" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Italic" })).toBeInTheDocument();
  });

  it("formats the selection from the toolbar and sends the HTML", async () => {
    const onChange = jest.fn();
    render(
      <RichTextEditor
        aria-label="Text"
        defaultValue="<p>Ballast water</p>"
        onChange={onChange}
      />,
    );
    await selectAll();
    const bold = screen.getByRole("button", { name: "Bold" });
    expect(bold).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(bold);
    expect(onChange).toHaveBeenLastCalledWith(
      "<p><strong>Ballast water</strong></p>",
    );
    await waitFor(() => expect(bold).toHaveAttribute("aria-pressed", "true"));
  });

  it("puts the HTML in a hidden input for a form, and nothing when empty", async () => {
    const { container } = render(
      <RichTextEditor
        aria-label="Text"
        name="content"
        defaultValue="<p>Ballast water</p>"
      />,
    );
    const input = () =>
      container.querySelector<HTMLInputElement>('input[name="content"]');
    await editorOf();
    expect(input()).toHaveValue("<p>Ballast water</p>");
    const { editor } = await editorOf();
    act(() => {
      editor.commands.clearContent(true);
    });
    expect(input()).toHaveValue("");
  });

  it("adds a link, with https:// when the address has no scheme", async () => {
    const onChange = jest.fn();
    render(
      <RichTextEditor
        aria-label="Text"
        defaultValue="<p>Guide</p>"
        onChange={onChange}
      />,
    );
    await selectAll();
    const link = screen.getByRole("button", { name: "Link" });
    expect(link).toHaveAttribute("aria-expanded", "false");
    expect(link).toHaveAttribute("aria-haspopup", "dialog");
    expect(link).not.toHaveAttribute("aria-pressed");
    await userEvent.click(link);
    expect(link).toHaveAttribute("aria-expanded", "true");
    await userEvent.type(
      await screen.findByLabelText("Link address"),
      "example.com/guide",
    );
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.stringContaining('href="https://example.com/guide"'),
    );
    expect(onChange.mock.lastCall?.[0]).toContain('rel="noopener noreferrer"');
  });

  it("refuses a javascript: link", async () => {
    const onChange = jest.fn();
    render(
      <RichTextEditor
        aria-label="Text"
        defaultValue="<p>Guide</p>"
        onChange={onChange}
      />,
    );
    await selectAll();
    await userEvent.click(screen.getByRole("button", { name: "Link" }));
    const address = await screen.findByLabelText("Link address");
    await userEvent.type(address, "javascript:alert(1)");
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(
      screen.getByText(DEFAULT_RICH_TEXT_EDITOR_LABELS.invalidLink),
    ).toBeInTheDocument();
    expect(address).toHaveAttribute("aria-invalid", "true");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("drops javascript: links and images from the HTML it is given", async () => {
    render(
      <RichTextEditor
        aria-label="Text"
        name="content"
        defaultValue={
          '<p><a href="javascript:alert(1)">Bad</a></p><p><img src="x.png"></p>'
        }
      />,
    );
    const { editor } = await editorOf();
    const html = editor.getHTML();
    expect(html).not.toContain("javascript:");
    expect(html).not.toContain("<img");
    expect(html).toContain("Bad");
    // The form posts what the editor keeps, not the HTML it was given.
    await waitFor(() =>
      expect(
        document.querySelector<HTMLInputElement>('input[name="content"]')
          ?.value,
      ).toBe(html),
    );
  });

  it("keeps the text read-only when disabled", async () => {
    render(
      <RichTextEditor aria-label="Text" defaultValue="<p>Text</p>" disabled />,
    );
    const { textbox } = await editorOf();
    expect(textbox).toHaveAttribute("contenteditable", "false");
    expect(textbox).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("button", { name: "Bold" })).toBeDisabled();
  });

  it("follows a new value without sending it back", async () => {
    const onChange = jest.fn();
    const { container, rerender } = render(
      <RichTextEditor
        aria-label="Text"
        name="content"
        value="<p>First</p>"
        onChange={onChange}
      />,
    );
    const { textbox, editor } = await editorOf();
    rerender(
      <RichTextEditor
        aria-label="Text"
        name="content"
        value={'<p>Second</p><p><img src="x.png"></p>'}
        onChange={onChange}
      />,
    );
    await waitFor(() => expect(textbox).toHaveTextContent("Second"));
    expect(onChange).not.toHaveBeenCalled();
    // The form posts what the editor shows, without the image it dropped.
    const input = container.querySelector<HTMLInputElement>(
      'input[name="content"]',
    );
    expect(input?.value).toBe(editor.getHTML());
    expect(input?.value).not.toContain("<img");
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
    render(
      <RichTextEditor
        aria-label="Text"
        defaultValue='<p>Plain <a href="https://example.com">linked</a></p>'
      />,
    );
    const { editor } = await editorOf();
    const link = screen.getByRole("button", { name: "Link" });
    act(() => {
      editor.commands.setTextSelection(2);
    });
    await waitFor(() => expect(link).toBeDisabled());
    act(() => {
      editor.commands.setTextSelection(9);
    });
    await waitFor(() => expect(link).toBeEnabled());
    await selectAll();
    await waitFor(() => expect(link).toBeEnabled());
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
    const { textbox } = await editorOf();
    expect(textbox).toHaveAttribute("id", "content");
    expect(textbox).toHaveAttribute("aria-describedby", "content-help");
    expect(textbox).toHaveAttribute("aria-invalid", "true");
  });
});
