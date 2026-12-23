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

/** What an input method does: writes in the page, then says it is done. */
async function compose(area: HTMLElement, text: string) {
  act(() => {
    area.dispatchEvent(new Event("compositionstart", { bubbles: true }));
    const paragraph = area.querySelector("p") as HTMLElement;
    paragraph.textContent = text;
    document.getSelection()?.collapse(paragraph.firstChild, text.length);
  });
  await settle();
  act(() => {
    area.dispatchEvent(new Event("compositionend", { bubbles: true }));
  });
  await settle(120);
}

it("keeps the space an input method puts after an address", async () => {
  const page = await openEditor();
  await page.select(["p"]);
  await compose(page.area, "https://a.com ");
  expect(page.html()).toMatch(/^<p><a [^>]+>https:\/\/a\.com<\/a> <\/p>$/);
});

describe("undo right after a typing rule brings back what was typed", () => {
  it.each([
    ["- ", "<p>hello</p><p>- </p>"],
    ["---", "<p>hello</p><p>---</p>"],
    ["a **b**", "<p>hello</p><p>a **b**</p>"],
  ])("%s", async (typed, expected) => {
    const page = await openEditor();
    await page.select(["p"]);
    await page.type(`hello\n${typed}`);
    expect(page.html()).not.toBe(expected);
    await page.press("{Control>}z{/Control}");
    expect(page.html()).toBe(expected);
  });
});

it("undoes a typed address and its link together", async () => {
  const page = await openEditor();
  await page.select(["p"]);
  await page.type("https://a.com ");
  await page.press("{Control>}z{/Control}");
  expect(page.html()).toBe("");
});

it("switches a mark off when the selection holds a code block", async () => {
  const page = await openEditor({
    defaultValue: "<p>one</p><pre><code>x</code></pre><p>two</p>",
  });
  await page.select(["one", 0], ["two", 3]);
  await page.click("Underline");
  expect(page.pressed("Underline")).toBe("true");
  await page.click("Underline");
  expect(page.html()).toBe("<p>one</p><pre><code>x</code></pre><p>two</p>");
});

describe("a block in a nested list", () => {
  it("becomes one list with the block after it", async () => {
    const page = await openEditor({
      defaultValue:
        "<ul><li><p>a</p><ul><li><p>b</p></li></ul></li></ul><p>e</p>",
    });
    await page.select(["a", 0], ["e", 1]);
    await page.click("Bulleted list");
    expect(page.html()).toBe(
      "<ul><li><p>a</p></li><li><p>b</p></li><li><p>e</p></li></ul><p></p>",
    );
  });

  it("leaves the outer list too when it becomes a heading", async () => {
    const page = await openEditor({
      defaultValue:
        "<ul><li><p>a</p><ul><li><p>b</p></li><li><p>c</p></li></ul></li></ul>",
    });
    await page.select(["b", 0]);
    await page.click("Heading");
    expect(page.html()).toBe(
      "<ul><li><p>a</p></li></ul><h2>b</h2><ul><li><p>c</p></li></ul><p></p>",
    );
  });
});

describe("an address pasted over", () => {
  const over = async (html: string, word: string, text = "https://a.com") => {
    const page = await openEditor({ defaultValue: html });
    await page.select([word, 0], [word, word.length]);
    await page.paste({ text });
    return page.html()?.replace(/<a [^>]*href="([^"]+)">/g, "<a $1>");
  };

  it("inline code replaces it", async () => {
    expect(await over("<p><code>ab</code></p>", "ab")).toBe(
      "<p><code>https://a.com</code></p>",
    );
  });

  it.each([
    ["with a new line after it", "https://a.com\n", "https://a.com"],
    ["without https://", "türkiye.com", "https://türkiye.com"],
  ])("text links it %s", async (_name, pasted, href) => {
    expect(await over("<p>word</p>", "word", pasted)).toBe(
      `<p><a ${href}>word</a></p>`,
    );
  });

  it("its own link keeps the text", async () => {
    expect(
      await over('<p><a href="https://a.com">word</a> x</p>', "word"),
    ).toBe("<p><a https://a.com>word</a> x</p>");
  });

  it("a rule replaces it", async () => {
    const page = await openEditor({ defaultValue: "<p>a</p><hr><p>b</p>" });
    await page.select(["hr"]);
    await page.paste({ text: "https://a.com" });
    expect(page.html()).not.toContain("<hr>");
    expect(page.html()).toContain(">https://a.com</a>");
  });

  it.each(["node.js", "first.last", "notes.docx"])(
    "text is only text when it is %s",
    async (name) => {
      expect(await over("<p>word</p>", "word", name)).toBe(`<p>${name}</p>`);
    },
  );
});

it.each([
  ["“https://a.com” ", "<p>“<a>https://a.com</a>” </p>"],
  ["https://a.com… ", "<p>https://a.com… </p>"],
])("links a typed %s without its signs", async (typed, expected) => {
  const page = await openEditor();
  await page.select(["p"]);
  await page.type(typed);
  expect(page.html()?.replace(/<a [^>]+>/g, "<a>")).toBe(expected);
});

it("ends a link that is typed over with a space", async () => {
  const page = await openEditor({
    defaultValue: '<p>a <a href="https://a.com">word</a></p>',
  });
  await page.select(["word", 0], ["word", 4]);
  await page.type(" b");
  expect(page.html()).toBe("<p>a  b</p>");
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

describe("long text does not slow the editor down", () => {
  it("when a space follows a long word", async () => {
    const page = await openEditor({
      defaultValue: `<p>${"a".repeat(100_000)} b</p>`,
    });
    await page.select(["aaa", 100_002]);
    await page.type(" ");
    expect(page.html()).toContain("a b </p>");
  }, 8_000);

  it("when an address with many brackets is pasted", async () => {
    const page = await openEditor();
    await page.select(["p"]);
    await page.paste({ text: `https://a.com${")".repeat(20_000)}` });
    expect(page.html()).toContain(">https://a.com</a>)");
  }, 8_000);
});

it.each([
  ["Heading", "<h2></h2>"],
  ["Bulleted list", "<ul><li><p></p></li></ul>"],
  ["Quote", "<blockquote><p></p></blockquote>"],
])("makes a %s of an empty text that is all selected", async (name, block) => {
  const page = await openEditor();
  await page.select(["p"]);
  await page.press("{Control>}a{/Control}");
  await page.click(name);
  const tag = block.slice(1, block.indexOf(">"));
  expect(page.area.querySelector(tag)).toBeInTheDocument();
});

it.each(["## ", "> ", "- ", "1. ", "---"])(
  "keeps %s in inline code as text",
  async (typed) => {
    const page = await openEditor({ defaultValue: "<p>a</p>" });
    await page.select(["a", 0]);
    await page.press("{Control>}e{/Control}");
    await page.type(typed);
    expect(page.area.querySelector("code")).toHaveTextContent(typed.trim());
    expect(page.area.querySelector("h2, blockquote, li, hr")).toBeNull();
  },
);

it("does not link the text before a selected rule", async () => {
  const page = await openEditor({
    defaultValue: "<p>https://a.com</p><hr><p>x</p>",
  });
  await page.select(["hr"]);
  await page.type(" ");
  expect(page.html()).not.toContain("<a ");
});

it("undoes a typing rule alone after an input method", async () => {
  const page = await openEditor();
  await page.select(["p"]);
  await compose(page.area, "a **b**");
  expect(page.html()).toBe("<p>a <strong>b</strong></p>");
  await page.press("{Control>}z{/Control}");
  expect(page.html()).toBe("<p>a **b**</p>");
});

it("adds a line at the end of code in a list item", async () => {
  const page = await openEditor({
    defaultValue: "<ul><li><p>a</p><pre><code>bcd</code></pre></li></ul>",
  });
  await page.select(["bcd", 3]);
  await page.press("{Enter}");
  await page.type("x");
  expect(page.area.querySelectorAll("li")).toHaveLength(1);
  expect(page.area.querySelector("pre")?.textContent).toBe("bcd\nx");
  await page.press("{Enter}{Enter}{Enter}");
  await page.type("y");
  expect(page.area.querySelector("li > pre + p")).toHaveTextContent("y");
});
