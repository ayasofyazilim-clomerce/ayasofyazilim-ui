import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as React from "react";
import { RichTextEditor } from "@ayasofyazilim-clomerce/ui/custom/rich-text-editor";
import { openEditor, settle, stubLayout } from "./helpers/rich-text-page";

/**
 * Where the ProseMirror engine differs from TipTap on purpose, and how the
 * view lives in React. What stayed the same is in
 * `rich-text-editor-behaviour.test.tsx`.
 */

jest.setTimeout(20_000);
beforeAll(stubLayout);

const LIST = "<ul><li><p>one</p></li><li><p>two</p></li></ul>";

describe("a text that ends in a heading, list or rule", () => {
  it("is not changed by a click into it", async () => {
    const page = await openEditor({ defaultValue: "<h2>a</h2>" });
    await page.select(["a", 1]);
    expect(page.onChange).not.toHaveBeenCalled();
    expect(page.html()).toBe("<h2>a</h2>");
    await page.type("b");
    expect(page.html()).toBe("<h2>ab</h2><p></p>");
  });

  it("is posted as it came when it is a new value", async () => {
    const page = await openEditor({ value: "<p>a</p>" });
    await page.setProps({ value: LIST });
    expect(page.html()).toBe(LIST);
    expect(page.onChange).not.toHaveBeenCalled();
  });
});

it("does not call onChange when `disabled` switches", async () => {
  const page = await openEditor({ defaultValue: "<p>a</p>" });
  await page.setProps({ disabled: true });
  expect(page.area).toHaveAttribute("contenteditable", "false");
  await page.setProps({ disabled: false });
  expect(page.area).toHaveAttribute("contenteditable", "true");
  expect(page.onChange).not.toHaveBeenCalled();
});

it("keeps a space for a line break between two marks", async () => {
  const page = await openEditor({ defaultValue: "<p><b>a</b>\n<i>b</i></p>" });
  expect(page.html()).toBe("<p><strong>a</strong> <em>b</em></p>");
});

it("copies a list as one line for each item", async () => {
  const page = await openEditor({
    defaultValue: `<p>start</p><ul><li><p>one</p><ol><li><p>in</p></li></ol></li><li><p>two</p></li></ul><p>end</p>`,
  });
  await page.select(["start", 0], ["end", 3]);
  expect(page.copyText()).toBe("start\n\none\nin\ntwo\n\nend");
});

it("pastes Markdown as the text it is", async () => {
  const page = await openEditor();
  await page.select(["p"]);
  await page.paste({ text: "**b**\n1. one" });
  expect(page.html()).toBe("<p>**b**</p><p>1. one</p>");
});

it("does not link text with an ftp address", async () => {
  const page = await openEditor({ defaultValue: "<p>word</p>" });
  await page.select(["word", 0], ["word", 4]);
  await page.paste({ text: "ftp://a.com" });
  expect(page.html()).toBe("<p>ftp://a.com</p>");
});

it("undoes a toolbar button in one step", async () => {
  const page = await openEditor({ defaultValue: `${LIST}<p>end</p>` });
  await page.select(["one", 1]);
  await page.click("Heading");
  await page.click("Undo");
  expect(page.html()).toBe(`${LIST}<p>end</p>`);
  expect(page.enabled("Undo")).toBe(false);
});

it("has nothing to undo when it drops part of the first value", async () => {
  const page = await openEditor({ value: '<p>a<img src="x.png"></p>' });
  expect(page.html()).toBe("<p>a</p>");
  expect(page.enabled("Undo")).toBe(false);
});

it("reads a deletion on Android at once", async () => {
  const agent = jest
    .spyOn(navigator, "userAgent", "get")
    .mockReturnValue("Mozilla/5.0 (Linux; Android 16)");
  const page = await openEditor({ defaultValue: "<p>word</p>" });
  await page.select(["word", 4]);
  const text = page.area.querySelector("p")?.firstChild as Text;
  act(() => {
    text.data = "wor";
    document.getSelection()?.collapse(text, 3);
    page.area.dispatchEvent(
      new InputEvent("input", {
        bubbles: true,
        inputType: "deleteContentBackward",
      }),
    );
  });
  expect(page.html()).toBe("<p>wor</p>");
  agent.mockRestore();
});

describe("in React", () => {
  const typeAtEnd = async (text: string) => {
    const area = await screen.findByRole("textbox", { name: "Text" });
    await settle();
    act(() => {
      area.focus();
      document.getSelection()?.collapse(area.querySelector("p"), 1);
    });
    await settle();
    await userEvent.keyboard(text);
    await settle();
  };

  it("works in Strict Mode, with one editable area", async () => {
    const onChange = jest.fn();
    render(
      <React.StrictMode>
        <RichTextEditor
          aria-label="Text"
          defaultValue="<p>a</p>"
          onChange={onChange}
        />
      </React.StrictMode>,
    );
    await typeAtEnd("b");
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith("<p>ab</p>");
    expect(document.querySelectorAll("[contenteditable]")).toHaveLength(1);
  });

  it("keeps the typed text when Activity hides and shows it", async () => {
    const page = (mode: "visible" | "hidden") => (
      <React.Activity mode={mode}>
        <RichTextEditor aria-label="Text" defaultValue="<p>a</p>" />
      </React.Activity>
    );
    const { rerender } = render(page("visible"));
    await typeAtEnd("b");
    rerender(page("hidden"));
    await settle();
    rerender(page("visible"));
    await typeAtEnd("c");
    expect(screen.getByRole("textbox")).toHaveTextContent("abc");
    expect(document.querySelectorAll("[contenteditable]")).toHaveLength(1);
  });
});
