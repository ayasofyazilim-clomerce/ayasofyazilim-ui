import {
  openEditor,
  stubLayout,
} from "./helpers/rich-text-page";

/**
 * What the editor does with HTML, keys, the toolbar and the clipboard, seen
 * from the page. Recorded on the editor's first engine (TipTap 3.35) and kept
 * unchanged for the next one, so stored texts and habits survive the change.
 */

type Page = Awaited<ReturnType<typeof openEditor>>;
type Case = [
  name: string,
  html: string,
  steps: (page: Page) => Promise<unknown>,
  expected: string,
];

// Typing letter by letter takes a while on a busy machine.
jest.setTimeout(20_000);

beforeAll(stubLayout);

const run = (cases: Case[]) =>
  it.each(cases)("%s", async (_name, html, steps, expected) => {
    const page = await openEditor({ defaultValue: html });
    await steps(page);
    expect(page.html()).toBe(expected);
  });

const ctrl = (key: string) => `{Control>}${key}{/Control}`;
const ctrlShift = (key: string) =>
  `{Control>}{Shift>}${key}{/Shift}{/Control}`;
const ctrlAlt = (key: string) => `{Control>}{Alt>}${key}{/Alt}{/Control}`;
const type = (text: string) => async (page: Page) => {
  await page.select(["p"]);
  await page.type(text);
};
const LIST = "<ul><li><p>one</p></li><li><p>two</p></li></ul><p>end</p>";
const LINK =
  '<a target="_blank" rel="noopener noreferrer" href="https://a.com">';

describe("keys", () => {
  // prettier-ignore
  run([
    ["bold", "<p>word next</p>", async (p) => { await p.select(["word", 0], ["word", 4]); await p.press(ctrl("b")); }, "<p><strong>word</strong> next</p>"],
    ["italic", "<p>word next</p>", async (p) => { await p.select(["word", 0], ["word", 4]); await p.press(ctrl("i")); }, "<p><em>word</em> next</p>"],
    ["underline", "<p>word next</p>", async (p) => { await p.select(["word", 0], ["word", 4]); await p.press(ctrl("u")); }, "<p><u>word</u> next</p>"],
    ["strikethrough", "<p>word next</p>", async (p) => { await p.select(["word", 0], ["word", 4]); await p.press(ctrlShift("s")); }, "<p><s>word</s> next</p>"],
    ["code", "<p>word next</p>", async (p) => { await p.select(["word", 0], ["word", 4]); await p.press(ctrl("e")); }, "<p><code>word</code> next</p>"],
    ["bold with the space after the word", "<p>word next</p>", async (p) => { await p.select(["word", 0], ["word", 5]); await p.press(ctrl("b")); }, "<p><strong>word </strong>next</p>"],
    ["bold on a bold word with the space after it", "<p><strong>word</strong> next</p>", async (p) => { await p.select(["word", 0], [" next", 1]); await p.press(ctrl("b")); }, "<p><strong>word </strong>next</p>"],
    ["bold on two bold words with a plain space between", "<p><strong>a</strong> <strong>b</strong></p>", async (p) => { await p.select(["a", 0], ["b", 1]); await p.press(ctrl("b")); }, "<p><strong>a b</strong></p>"],
    ["bold on a partly bold text", "<p><strong>one</strong> two</p>", async (p) => { await p.select(["one", 0], [" two", 4]); await p.press(ctrl("b")); }, "<p><strong>one two</strong></p>"],
    ["bold twice", "<p>word</p>", async (p) => { await p.select(["word", 0], ["word", 4]); await p.press(ctrl("b")); await p.press(ctrl("b")); }, "<p>word</p>"],
    ["bold with no selection, then typing", "<p>a</p>", async (p) => { await p.select(["a", 1]); await p.press(ctrl("b")); await p.type("b"); }, "<p>a<strong>b</strong></p>"],
    ["code takes other marks off", "<p><strong>word</strong></p>", async (p) => { await p.select(["word", 0], ["word", 4]); await p.press(ctrl("e")); }, "<p><code>word</code></p>"],
    ["bold on code", "<p><code>word</code></p>", async (p) => { await p.select(["word", 0], ["word", 4]); await p.press(ctrl("b")); }, "<p><code>word</code></p>"],
    ["bold goes on after Enter", "<p><strong>a</strong></p>", async (p) => { await p.select(["a", 1]); await p.press("{Enter}"); await p.type("b"); }, "<p><strong>a</strong></p><p><strong>b</strong></p>"],
    ["bold goes on in the next item", "<ul><li><p><strong>a</strong></p></li></ul>", async (p) => { await p.select(["a", 1]); await p.press("{Enter}"); await p.type("b"); }, "<ul><li><p><strong>a</strong></p></li><li><p><strong>b</strong></p></li></ul><p></p>"],
    ["a link ends at Enter", `<p>${LINK}a</a></p>`, async (p) => { await p.select(["a", 1]); await p.press("{Enter}"); await p.type("b"); }, "<p><a target=\"_blank\" rel=\"noopener noreferrer\" href=\"https://a.com\">a</a></p><p>b</p>"],
    ["bold goes on after a line break", "<p><strong>a</strong></p>", async (p) => { await p.select(["a", 1]); await p.press("{Shift>}{Enter}{/Shift}"); await p.type("b"); }, "<p><strong>a</strong><br><strong>b</strong></p>"],
    ["heading 2", "<p>a</p>", async (p) => { await p.select(["a", 1]); await p.press(ctrlAlt("2")); }, "<h2>a</h2><p></p>"],
    ["heading 3 twice", "<p>a</p>", async (p) => { await p.select(["a", 1]); await p.press(ctrlAlt("3")); await p.press(ctrlAlt("3")); }, "<p>a</p><p></p>"],
    ["paragraph", "<h2>a</h2>", async (p) => { await p.select(["a", 1]); await p.press(ctrlAlt("0")); }, "<p>a</p><p></p>"],
    ["paragraph takes an item out of its list", LIST, async (p) => { await p.select(["one", 1]); await p.press(ctrlAlt("0")); }, "<p>one</p><ul><li><p>two</p></li></ul><p>end</p>"],
    ["Enter in the middle of a heading", "<h2>ab</h2><p>c</p>", async (p) => { await p.select(["ab", 1]); await p.press("{Enter}"); }, "<h2>a</h2><h2>b</h2><p>c</p>"],
    ["Enter at the end of a heading", "<h2>ab</h2><p>c</p>", async (p) => { await p.select(["ab", 2]); await p.press("{Enter}"); }, "<h2>ab</h2><p></p><p>c</p>"],
    ["Enter at the start of a heading", "<h2>ab</h2><p>c</p>", async (p) => { await p.select(["ab", 0]); await p.press("{Enter}"); }, "<p></p><h2>ab</h2><p>c</p>"],
    ["Enter twice leaves a quote", "<blockquote><p>a</p></blockquote><p>c</p>", async (p) => { await p.select(["a", 1]); await p.press("{Enter}{Enter}"); await p.type("x"); }, "<blockquote><p>a</p></blockquote><p>x</p><p>c</p>"],
    ["numbered list", "<p>a</p>", async (p) => { await p.select(["a", 1]); await p.press(ctrlShift("7")); }, "<ol><li><p>a</p></li></ol><p></p>"],
    ["bulleted list", "<p>a</p>", async (p) => { await p.select(["a", 1]); await p.press(ctrlShift("8")); }, "<ul><li><p>a</p></li></ul><p></p>"],
    ["quote", "<p>a</p>", async (p) => { await p.select(["a", 1]); await p.press(ctrlShift("b")); }, "<blockquote><p>a</p></blockquote><p></p>"],
    ["quote twice", "<p>a</p>", async (p) => { await p.select(["a", 1]); await p.press(ctrlShift("b")); await p.press(ctrlShift("b")); }, "<p>a</p><p></p>"],
    ["code block", "<p>a</p>", async (p) => { await p.select(["a", 1]); await p.press(ctrlAlt("c")); }, "<pre><code>a</code></pre><p></p>"],
    ["code block in a list", LIST, async (p) => { await p.select(["one", 1]); await p.press(ctrlAlt("c")); }, "<pre><code>one</code></pre><ul><li><p>two</p></li></ul><p>end</p>"],
    ["line break", "<p>ab</p>", async (p) => { await p.select(["ab", 1]); await p.press("{Shift>}{Enter}{/Shift}"); }, "<p>a<br>b</p>"],
    ["line break with Ctrl", "<p>ab</p>", async (p) => { await p.select(["ab", 1]); await p.press(ctrl("{Enter}")); }, "<p>a<br>b</p>"],
    ["undo and redo", "<p>word</p>", async (p) => { await p.select(["word", 0], ["word", 4]); await p.press(ctrl("b")); await p.press(ctrl("i")); await p.press(ctrl("z")); await p.press(ctrl("z")); await p.press(ctrlShift("z")); }, "<p><strong>word</strong></p>"],
    ["redo with Ctrl+Y", "<p>word</p>", async (p) => { await p.select(["word", 0], ["word", 4]); await p.press(ctrl("b")); await p.press(ctrl("z")); await p.press(ctrl("y")); }, "<p><strong>word</strong></p>"],
    ["select all, delete, type", "<h2><strong>a</strong></h2><p>b</p>", async (p) => { await p.select(["a", 0]); await p.press(ctrl("a")); await p.press("{Backspace}"); await p.type("c"); }, "<p>c</p>"],
    ["everything selected by hand, then deleted", "<h2><strong>a</strong></h2><ul><li><p>b</p></li></ul><p>c</p>", async (p) => { await p.select(["a", 0], ["c", 1]); await p.press("{Delete}"); await p.type("d"); }, "<p>d</p><p></p>"],
    ["Backspace at the start of a quote", "<blockquote><p>a</p></blockquote>", async (p) => { await p.select(["a", 0]); await p.press("{Backspace}"); }, "<p>a</p><p></p>"],
    ["Backspace in an empty heading at the start", "<h2></h2><p>a</p>", async (p) => { await p.select(["h2"]); await p.press("{Backspace}"); await p.type("x"); }, "<p>x</p><p>a</p>"],
    ["Backspace at the start of a heading with text", "<h2>a</h2><p>b</p>", async (p) => { await p.select(["a", 0]); await p.press("{Backspace}"); await p.type("x"); }, "<h2>xa</h2><p>b</p>"],
    ["Backspace in an empty heading further on", "<p>a</p><h2></h2><p>b</p>", async (p) => { await p.select(["h2"]); await p.press("{Backspace}"); }, "<p>a</p><p>b</p>"],
    ["ArrowRight at the end of a link", `<p>${LINK}x</a></p><p>b</p>`, async (p) => { await p.select(["x", 1]); await p.press("{ArrowRight}"); }, "<p><a target=\"_blank\" rel=\"noopener noreferrer\" href=\"https://a.com\">x</a> </p><p>b</p>"],
    ["ArrowRight at the end of code", "<p><code>x</code></p><p>b</p>", async (p) => { await p.select(["x", 1]); await p.press("{ArrowRight}"); }, "<p><code>x</code> </p><p>b</p>"],
    ["Enter on a selected rule's neighbour", "<p>a</p><hr><p>b</p>", async (p) => { await p.select(["b", 0]); await p.press("{Backspace}"); await p.press("{Enter}"); }, "<p>a</p><p></p><p>b</p>"],
  ]);
});

describe("lists", () => {
  // prettier-ignore
  run([
    ["Enter", LIST, async (p) => { await p.select(["one", 3]); await p.press("{Enter}"); await p.type("x"); }, "<ul><li><p>one</p></li><li><p>x</p></li><li><p>two</p></li></ul><p>end</p>"],
    ["Enter in the middle", LIST, async (p) => { await p.select(["one", 1]); await p.press("{Enter}"); }, "<ul><li><p>o</p></li><li><p>ne</p></li><li><p>two</p></li></ul><p>end</p>"],
    ["Enter twice leaves the list", "<ul><li><p>one</p></li></ul>", async (p) => { await p.select(["one", 3]); await p.press("{Enter}{Enter}"); await p.type("x"); }, "<ul><li><p>one</p></li></ul><p>x</p><p></p>"],
    ["Enter twice in the middle", LIST, async (p) => { await p.select(["one", 3]); await p.press("{Enter}{Enter}"); await p.type("x"); }, "<ul><li><p>one</p></li></ul><p>x</p><ul><li><p>two</p></li></ul><p>end</p>"],
    ["Enter twice in a nested list", "<ul><li><p>one</p><ul><li><p>in</p></li></ul></li></ul>", async (p) => { await p.select(["in", 2]); await p.press("{Enter}{Enter}"); await p.type("x"); }, "<ul><li><p>one</p><ul><li><p>in</p></li></ul></li><li><p>x</p></li></ul><p></p>"],
    ["Tab", LIST, async (p) => { await p.select(["two", 1]); await p.press("{Tab}"); }, "<ul><li><p>one</p><ul><li><p>two</p></li></ul></li></ul><p>end</p>"],
    ["Tab and Shift+Tab", LIST, async (p) => { await p.select(["two", 1]); await p.press("{Tab}"); await p.press("{Shift>}{Tab}{/Shift}"); }, "<ul><li><p>one</p></li><li><p>two</p></li></ul><p>end</p>"],
    ["Shift+Tab at the outer level", LIST, async (p) => { await p.select(["two", 1]); await p.press("{Shift>}{Tab}{/Shift}"); }, "<ul><li><p>one</p></li></ul><p>two</p><p>end</p>"],
    ["Tab in the paragraph after a list", LIST, async (p) => { await p.select(["end", 0]); await p.press("{Tab}"); }, "<ul><li><p>one</p></li><li><p>two</p><p>end</p></li></ul><p></p>"],
    ["Backspace at the start of the first item", LIST, async (p) => { await p.select(["one", 0]); await p.press("{Backspace}"); }, "<p>one</p><ul><li><p>two</p></li></ul><p>end</p>"],
    ["Backspace at the start of the second item", LIST, async (p) => { await p.select(["two", 0]); await p.press("{Backspace}"); }, "<ul><li><p>one</p></li></ul><p>two</p><p>end</p>"],
    ["Backspace in the paragraph after a list", LIST, async (p) => { await p.select(["end", 0]); await p.press("{Backspace}"); }, "<ul><li><p>one</p></li><li><p>twoend</p></li></ul><p></p>"],
    ["Delete at the end of an item", LIST, async (p) => { await p.select(["one", 3]); await p.press("{Delete}"); }, "<ul><li><p>onetwo</p></li></ul><p>end</p>"],
    ["Delete at the end of the last item", LIST, async (p) => { await p.select(["two", 3]); await p.press("{Delete}"); }, "<ul><li><p>one</p></li><li><p>two</p></li><li><p>end</p></li></ul><p></p>"],
    ["Delete before an item that holds a list", "<ul><li><p>one</p></li><li><p>two</p><ul><li><p>in</p></li></ul></li></ul><p>end</p>", async (p) => { await p.select(["one", 3]); await p.press("{Delete}"); }, "<ul><li><p>onetwo</p><ul><li><p>in</p></li></ul></li></ul><p>end</p>"],
    ["Delete before an item's second paragraph", "<ul><li><p>one</p><p>more</p></li></ul><p>end</p>", async (p) => { await p.select(["one", 3]); await p.press("{Delete}"); }, "<ul><li><p>onemore</p></li></ul><p>end</p>"],
    ["Backspace after a nested list", "<ul><li><p>one</p><ul><li><p>in</p></li></ul></li></ul><p>end</p>", async (p) => { await p.select(["end", 0]); await p.press("{Backspace}"); }, "<ul><li><p>one</p><ul><li><p>inend</p></li></ul></li></ul><p></p>"],
    ["Backspace in an item's second paragraph", "<ul><li><p>one</p><p>more</p></li></ul><p>end</p>", async (p) => { await p.select(["more", 0]); await p.press("{Backspace}"); }, "<ul><li><p>onemore</p></li></ul><p>end</p>"],
    ["Backspace at the start of a nested item", "<ul><li><p>one</p><ul><li><p>in</p></li><li><p>on</p></li></ul></li></ul><p>end</p>", async (p) => { await p.select(["in", 0]); await p.press("{Backspace}"); }, "<ul><li><p>one</p></li><li><p>in</p><ul><li><p>on</p></li></ul></li></ul><p>end</p>"],
    ["Ctrl+Enter", LIST, async (p) => { await p.select(["one", 1]); await p.press(ctrl("{Enter}")); }, "<ul><li><p>o<br>ne</p></li><li><p>two</p></li></ul><p>end</p>"],
    ["Delete before a nested list", "<ul><li><p>one</p><ul><li><p>in</p></li><li><p>on</p></li></ul></li><li><p>two</p></li></ul>", async (p) => { await p.select(["one", 3]); await p.press("{Delete}"); }, "<ul><li><p>one</p><p>in</p><ul><li><p>on</p></li></ul></li><li><p>two</p></li></ul><p></p>"],
    ["Delete at the end of a nested list", "<ul><li><p>one</p><ul><li><p>in</p></li></ul></li><li><p>two</p></li></ul>", async (p) => { await p.select(["in", 2]); await p.press("{Delete}"); }, "<ul><li><p>one</p><ul><li><p>intwo</p></li></ul></li></ul><p></p>"],
    ["Delete before a list", "<p>a</p><ul><li><p>one</p></li><li><p>two</p></li></ul>", async (p) => { await p.select(["a", 1]); await p.press("{Delete}"); }, "<p>a</p><p>one</p><ul><li><p>two</p></li></ul><p></p>"],
  ]);
});

describe("code blocks", () => {
  const CODE = "<pre><code>ab</code></pre><p>end</p>";
  // prettier-ignore
  run([
    ["Enter", CODE, async (p) => { await p.select(["ab", 1]); await p.press("{Enter}"); }, "<pre><code>a\nb</code></pre><p>end</p>"],
    ["three Enters at the end leave it", CODE, async (p) => { await p.select(["ab", 2]); await p.press("{Enter}{Enter}{Enter}"); await p.type("x"); }, "<pre><code>ab</code></pre><p>x</p><p>end</p>"],
    ["Ctrl+Enter leaves it", CODE, async (p) => { await p.select(["ab", 1]); await p.press(ctrl("{Enter}")); await p.type("x"); }, "<pre><code>ab</code></pre><p>x</p><p>end</p>"],
    ["Shift+Enter leaves it", CODE, async (p) => { await p.select(["ab", 1]); await p.press("{Shift>}{Enter}{/Shift}"); await p.type("x"); }, "<pre><code>ab</code></pre><p>x</p><p>end</p>"],
    ["Backspace at the start of the text", CODE, async (p) => { await p.select(["ab", 0]); await p.press("{Backspace}"); }, "<p>ab</p><p>end</p>"],
    ["Backspace in an empty one", "<p>a</p><pre><code></code></pre><p>b</p>", async (p) => { await p.select(["pre code"]); await p.press("{Backspace}"); }, "<p>a</p><p></p><p>b</p>"],
    ["ArrowDown at the end of the text", "<pre><code>ab</code></pre>", async (p) => { await p.select(["ab", 2]); await p.press("{ArrowDown}"); await p.type("x"); }, "<pre><code>ab</code></pre><p>x</p>"],
    ["ArrowUp at the start of the text", CODE, async (p) => { await p.select(["ab", 0]); await p.press("{ArrowUp}"); await p.type("x"); }, "<p>x</p><pre><code>ab</code></pre><p>end</p>"],
    ["bold does nothing", CODE, async (p) => { await p.select(["ab", 0], ["ab", 2]); await p.press(ctrl("b")); }, "<pre><code>ab</code></pre><p>end</p>"],
  ]);
});

describe("the toolbar", () => {
  // prettier-ignore
  run([
    ["Heading in a list takes the item out", LIST, async (p) => { await p.select(["one", 1]); await p.click("Heading"); }, "<h2>one</h2><ul><li><p>two</p></li></ul><p>end</p>"],
    ["Heading on the last item", LIST, async (p) => { await p.select(["two", 1]); await p.click("Heading"); }, "<ul><li><p>one</p></li></ul><h2>two</h2><p>end</p>"],
    ["Heading in a nested list", "<ul><li><p>one</p><ul><li><p>in</p></li></ul></li></ul><p>end</p>", async (p) => { await p.select(["in", 1]); await p.click("Heading"); }, "<ul><li><p>one</p></li></ul><h2>in</h2><p>end</p>"],
    ["Heading on two items", LIST, async (p) => { await p.select(["one", 1], ["two", 1]); await p.click("Heading"); }, "<h2>one</h2><h2>two</h2><p>end</p>"],
    ["Heading on an item and the text after it", LIST, async (p) => { await p.select(["two", 1], ["end", 1]); await p.click("Heading"); }, "<ul><li><p>one</p></li><li><p>two</p></li></ul><h2>end</h2><p></p>"],
    ["Numbered list on an item and the text after it", LIST, async (p) => { await p.select(["two", 1], ["end", 1]); await p.click("Numbered list"); }, "<ul><li><p>one</p></li></ul><ol><li><p>two</p></li><li><p>end</p></li></ol><p></p>"],
    ["Heading on an item's second paragraph", "<ul><li><p>a</p><p>b</p></li></ul>", async (p) => { await p.select(["b", 1]); await p.click("Heading"); }, "<ul><li><p>a</p><h2>b</h2></li></ul><p></p>"],
    ["Heading in a quote", "<blockquote><p>a</p></blockquote>", async (p) => { await p.select(["a", 1]); await p.click("Heading"); }, "<blockquote><h2>a</h2></blockquote><p></p>"],
    ["Subheading on a heading", "<h2>a</h2>", async (p) => { await p.select(["a", 1]); await p.click("Subheading"); }, "<h3>a</h3><p></p>"],
    ["Heading on several paragraphs", "<p>a</p><p>b</p>", async (p) => { await p.select(["a", 0], ["b", 1]); await p.click("Heading"); }, "<h2>a</h2><h2>b</h2><p></p>"],
    ["Bulleted list on a heading", "<h2>a</h2>", async (p) => { await p.select(["a", 1]); await p.click("Bulleted list"); }, "<ul><li><p>a</p></li></ul><p></p>"],
    ["Bulleted list on a code block", "<pre><code>a</code></pre>", async (p) => { await p.select(["a", 1]); await p.click("Bulleted list"); }, "<ul><li><p>a</p></li></ul><p></p>"],
    ["Bulleted list between two lists", "<ul><li><p>a</p></li></ul><p>b</p><ul><li><p>c</p></li></ul>", async (p) => { await p.select(["b", 1]); await p.click("Bulleted list"); }, "<ul><li><p>a</p></li><li><p>b</p></li><li><p>c</p></li></ul><p></p>"],
    ["Bulleted list on several paragraphs", "<p>a</p><p>b</p><p>c</p>", async (p) => { await p.select(["a", 0], ["b", 1]); await p.click("Bulleted list"); }, "<ul><li><p>a</p></li><li><p>b</p></li></ul><p>c</p>"],
    ["Bulleted list on a heading and a paragraph", "<h2>a</h2><p>b</p>", async (p) => { await p.select(["a", 0], ["b", 1]); await p.click("Bulleted list"); }, "<ul><li><p>a</p></li><li><p>b</p></li></ul><p></p>"],
    ["Bulleted list off", LIST, async (p) => { await p.select(["one", 1]); await p.click("Bulleted list"); }, "<p>one</p><ul><li><p>two</p></li></ul><p>end</p>"],
    ["Bulleted list off on all items", LIST, async (p) => { await p.select(["one", 1], ["two", 1]); await p.click("Bulleted list"); }, "<p>one</p><p>two</p><p>end</p>"],
    ["Bulleted list off after select all", "<ul><li><p>one</p></li><li><p>two</p></li></ul>", async (p) => { await p.select(["one", 1]); await p.press(ctrl("a")); await p.click("Bulleted list"); }, "<ul><li><p>one</p></li><li><p>two</p></li><li><p></p></li></ul><p></p>"],
    ["Bulleted to numbered", LIST, async (p) => { await p.select(["two", 1]); await p.click("Numbered list"); }, "<ol><li><p>one</p></li><li><p>two</p></li></ol><p>end</p>"],
    ["Nested bulleted to numbered", "<ul><li><p>one</p><ul><li><p>in</p></li></ul></li></ul>", async (p) => { await p.select(["in", 1]); await p.click("Numbered list"); }, "<ul><li><p>one</p><ol><li><p>in</p></li></ol></li></ul><p></p>"],
    ["Numbered next to letters stays apart", '<ol type="a"><li><p>a</p></li></ol><p>b</p>', async (p) => { await p.select(["b", 1]); await p.click("Numbered list"); }, "<ol type=\"a\"><li><p>a</p></li></ol><ol><li><p>b</p></li></ol><p></p>"],
    ["Quote on a list", LIST, async (p) => { await p.select(["one", 1]); await p.click("Quote"); }, "<ul><li><p>one</p></li><li><p>two</p></li></ul><p>end</p>"],
    ["Quote on several paragraphs, twice", "<p>a</p><p>b</p>", async (p) => { await p.select(["a", 0], ["b", 1]); await p.click("Quote"); await p.click("Quote"); }, "<p>a</p><p>b</p><p></p>"],
    ["Quote off in a list in a quote", "<blockquote><ul><li><p>a</p></li></ul></blockquote>", async (p) => { await p.select(["a", 1]); await p.click("Quote"); }, "<blockquote><p>a</p></blockquote><p></p>"],
    ["Bold in a list", LIST, async (p) => { await p.select(["one", 0], ["two", 3]); await p.click("Bold"); }, "<ul><li><p><strong>one</strong></p></li><li><p><strong>two</strong></p></li></ul><p>end</p>"],
    ["Remove link", `<p>a ${LINK}link</a> b</p>`, async (p) => { await p.select(["link", 2]); await p.click("Remove link"); }, "<p>a link b</p>"],
    ["Undo and redo", "<p>a</p>", async (p) => { await p.select(["a", 0], ["a", 1]); await p.click("Bold"); await p.click("Undo"); await p.click("Redo"); }, "<p><strong>a</strong></p>"],
  ]);

  it("shows what is on, and only when all of the selection has it", async () => {
    const page = await openEditor({
      defaultValue:
        "<p><strong>one</strong> two</p><blockquote><ul><li><p>three</p></li></ul></blockquote><h3>four</h3>",
    });
    await page.select(["one", 0], ["one", 3]);
    expect(page.pressed("Bold")).toBe("true");
    await page.select(["one", 0], [" two", 1]);
    expect(page.pressed("Bold")).toBe("false");
    await page.select(["one", 1]);
    expect(page.pressed("Bold")).toBe("true");
    expect(page.pressed("Quote")).toBe("false");
    await page.select(["three", 1]);
    expect(page.pressed("Quote")).toBe("true");
    expect(page.pressed("Bulleted list")).toBe("true");
    expect(page.pressed("Numbered list")).toBe("false");
    await page.select(["four", 1]);
    expect(page.pressed("Subheading")).toBe("true");
    expect(page.pressed("Heading")).toBe("false");
    expect(page.enabled("Undo")).toBe(false);
    await page.press(ctrl("{Alt>}2{/Alt}"));
    expect(page.enabled("Undo")).toBe(true);
    expect(page.enabled("Redo")).toBe(false);
  });
});

describe("typing rules", () => {
  // prettier-ignore
  run([
    ["heading", "", type("## a"), "<h2>a</h2><p></p>"],
    ["subheading", "", type("### a"), "<h3>a</h3><p></p>"],
    ["one # is text", "", type("# a"), "<p># a</p>"],
    ["bullet with -", "", type("- a"), "<ul><li><p>a</p></li></ul><p></p>"],
    ["bullet with *", "", type("* a"), "<ul><li><p>a</p></li></ul><p></p>"],
    ["bullet with +", "", type("+ a"), "<ul><li><p>a</p></li></ul><p></p>"],
    ["number", "", type("1. a"), "<ol><li><p>a</p></li></ol><p></p>"],
    ["number from 3", "", type("3. a"), "<ol start=\"3\"><li><p>a</p></li></ol><p></p>"],
    ["quote", "", type("> a"), "<blockquote><p>a</p></blockquote><p></p>"],
    ["rule with ---", "", type("---a"), "<hr><p>a</p>"],
    ["rule with ___", "", type("___ a"), "<hr><p>a</p>"],
    ["rule with ***", "", type("*** a"), "<hr><p>a</p>"],
    ["code block", "", type("``` a"), "<pre><code>a</code></pre><p></p>"],
    ["code block with a language", "", type("```js a"), "<pre><code class=\"language-js\">a</code></pre><p></p>"],
    ["code block with ~~~", "", type("~~~ a"), "<pre><code>a</code></pre><p></p>"],
    ["code block with Enter", "", type("```js\na"), "<pre><code class=\"language-js\">a</code></pre><p></p>"],
    ["bold with **", "", type("a **b** c"), "<p>a <strong>b</strong> c</p>"],
    ["bold with __", "", type("a __b__ c"), "<p>a <strong>b</strong> c</p>"],
    ["italic with *", "", type("a *b* c"), "<p>a <em>b</em> c</p>"],
    ["italic with _", "", type("a _b_ c"), "<p>a <em>b</em> c</p>"],
    ["strikethrough", "", type("a ~~b~~ c"), "<p>a <s>b</s> c</p>"],
    ["code", "", type("a `b` c"), "<p>a <code>b</code> c</p>"],
    ["no bold inside a word", "", type("a**b** c"), "<p>a**b** c</p>"],
    ["no italic in snake_case_name", "", type("snake_case_name "), "<p>snake_case_name </p>"],
    ["none in code", "<pre><code>x</code></pre><p>y</p>", async (p) => { await p.select(["x", 1]); await p.type(" **b** "); }, "<pre><code>x **b** </code></pre><p>y</p>"],
    ["a list joins the one before", "<ul><li><p>a</p></li></ul><p></p><p>z</p>", async (p) => { await p.select(["ul + p"]); await p.type("- b"); }, "<ul><li><p>a</p></li><li><p>b</p></li></ul><p>z</p>"],
    ["a list does not join the one after", "<p></p><ul><li><p>a</p></li></ul>", async (p) => { await p.select(["p"]); await p.type("- b"); }, "<ul><li><p>b</p></li></ul><ul><li><p>a</p></li></ul><p></p>"],
    ["a list goes on with its next number", "<ol><li><p>a</p></li></ol><p></p><p>z</p>", async (p) => { await p.select(["ol + p"]); await p.type("2. b"); }, "<ol><li><p>a</p></li><li><p>b</p></li></ol><p>z</p>"],
    ["a list with another number stays apart", "<ol><li><p>a</p></li></ol><p></p><p>z</p>", async (p) => { await p.select(["ol + p"]); await p.type("5. b"); }, "<ol><li><p>a</p></li></ol><ol start=\"5\"><li><p>b</p></li></ol><p>z</p>"],
    ["Backspace brings back ##", "", async (p) => { await type("## ")(p); await p.press("{Backspace}"); await p.type("a"); }, "<p>## a</p>"],
    ["Backspace brings back -", "", async (p) => { await type("- ")(p); await p.press("{Backspace}"); await p.type("a"); }, "<p>- a</p>"],
    ["Backspace brings back **b**", "", async (p) => { await type("**b**")(p); await p.press("{Backspace}"); await p.type("a"); }, "<p>**b**a</p>"],
  ]);
});

describe("links", () => {
  const over = (text: string) => async (page: Page) => {
    await page.select(["word", 0], ["word", 4]);
    await page.paste({ text });
  };
  // prettier-ignore
  run([
    ["typed https", "", type("https://a.com b"), "<p><a target=\"_blank\" rel=\"noopener noreferrer\" href=\"https://a.com\">https://a.com</a> b</p>"],
    ["typed http", "", type("http://a.com b"), "<p><a target=\"_blank\" rel=\"noopener noreferrer\" href=\"http://a.com\">http://a.com</a> b</p>"],
    ["typed mailto", "", type("mailto:a@b.com b"), "<p><a target=\"_blank\" rel=\"noopener noreferrer\" href=\"mailto:a@b.com\">mailto:a@b.com</a> b</p>"],
    ["typed, then Enter", "", type("https://a.com\nb"), "<p><a target=\"_blank\" rel=\"noopener noreferrer\" href=\"https://a.com\">https://a.com</a></p><p>b</p>"],
    ["typed, then a line break", "", async (p) => { await type("https://a.com")(p); await p.press("{Shift>}{Enter}{/Shift}"); }, "<p><a target=\"_blank\" rel=\"noopener noreferrer\" href=\"https://a.com\">https://a.com</a><br></p>"],
    ["typed in brackets", "", type("(https://a.com) b"), "<p>(<a target=\"_blank\" rel=\"noopener noreferrer\" href=\"https://a.com\">https://a.com</a>) b</p>"],
    ["typed in square brackets", "", type("[https://a.com] b"), "<p>[<a target=\"_blank\" rel=\"noopener noreferrer\" href=\"https://a.com\">https://a.com</a>] b</p>"],
    ["typed with a lone bracket", "", type("https://a.com) b"), "<p>https://a.com) b</p>"],
    ["typed www", "", type("www.a.com b"), "<p>www.a.com b</p>"],
    ["typed email", "", type("a@b.com b"), "<p>a@b.com b</p>"],
    ["typed bare name", "", type("example.com b"), "<p>example.com b</p>"],
    ["typed with a full stop", "", type("https://a.com. b"), "<p>https://a.com. b</p>"],
    ["typed with a comma", "", type("https://a.com, b"), "<p>https://a.com, b</p>"],
    ["typed with a path and query", "", type("https://a.com/x_y?z=1#q b"), "<p><a target=\"_blank\" rel=\"noopener noreferrer\" href=\"https://a.com/x_y?z=1#q\">https://a.com/x_y?z=1#q</a> b</p>"],
    ["typed without a domain ending", "", type("https://a b"), "<p><a target=\"_blank\" rel=\"noopener noreferrer\" href=\"https://a\">https://a</a> b</p>"],
    ["typed localhost with a port", "", type("http://localhost:3000 b"), "<p><a target=\"_blank\" rel=\"noopener noreferrer\" href=\"http://localhost:3000\">http://localhost:3000</a> b</p>"],
    ["typed in code", "<p><code>x</code></p>", async (p) => { await p.select(["x", 1]); await p.type(" https://a.com b"); }, "<p><code>x https://a.com b</code></p>"],
    ["typing at the end", `<p>${LINK}x</a></p>`, async (p) => { await p.select(["x", 1]); await p.type("y z"); }, "<p><a target=\"_blank\" rel=\"noopener noreferrer\" href=\"https://a.com\">xy</a> z</p>"],
    ["pasted text", "<p></p>", (p) => p.paste({ text: "see https://a.com/x, example.com, a@b.com and mailto:a@b.com." }), "<p>see <a target=\"_blank\" rel=\"noopener noreferrer\" href=\"https://a.com/x\">https://a.com/x</a>, example.com, a@b.com and <a target=\"_blank\" rel=\"noopener noreferrer\" href=\"mailto:a@b.com\">mailto:a@b.com</a>.</p>"],
    ["pasted HTML text", "<p></p>", (p) => p.paste({ html: "<p>see https://a.com now</p>", text: "x" }), "<p>see <a target=\"_blank\" rel=\"noopener noreferrer\" href=\"https://a.com\">https://a.com</a> now</p>"],
    ["pasted in brackets and with signs", "<p></p>", (p) => p.paste({ text: "(https://a.com/x) https://a.com/?q=1! https://a.com/a_(b) \"https://a.com\"" }), "<p>(<a target=\"_blank\" rel=\"noopener noreferrer\" href=\"https://a.com/x\">https://a.com/x</a>) <a target=\"_blank\" rel=\"noopener noreferrer\" href=\"https://a.com/?q=1\">https://a.com/?q=1</a>! <a target=\"_blank\" rel=\"noopener noreferrer\" href=\"https://a.com/a_(b)\">https://a.com/a_(b)</a> \"<a target=\"_blank\" rel=\"noopener noreferrer\" href=\"https://a.com\">https://a.com</a>\"</p>"],
    ["pasted address alone", "<p></p>", (p) => p.paste({ text: "https://a.com" }), "<p><a target=\"_blank\" rel=\"noopener noreferrer\" href=\"https://a.com\">https://a.com</a></p>"],
    ["pasted into code", "<pre><code>x</code></pre><p>y</p>", async (p) => { await p.select(["x", 1]); await p.paste({ text: "https://a.com" }); }, "<pre><code>xhttps://a.com</code></pre><p>y</p>"],
    ["pasted link", "<p></p>", (p) => p.paste({ html: '<a href="https://a.com">a</a> <a href="javascript:alert(1)">b</a>', text: "x" }), "<p><a target=\"_blank\" rel=\"noopener noreferrer\" href=\"https://a.com\">a</a> b</p>"],
    ["address pasted over text", "<p>word</p>", over("https://a.com"), "<p><a target=\"_blank\" rel=\"noopener noreferrer\" href=\"https://a.com\">word</a></p>"],
    ["bare name pasted over text", "<p>word</p>", over("example.com"), "<p><a target=\"_blank\" rel=\"noopener noreferrer\" href=\"https://example.com\">word</a></p>"],
    ["email pasted over text", "<p>word</p>", over("a@b.com"), "<p><a target=\"_blank\" rel=\"noopener noreferrer\" href=\"mailto:a@b.com\">word</a></p>"],
    ["words pasted over text", "<p>word</p>", over("two words"), "<p>two words</p>"],
    ["address with a path pasted over text", "<p>word</p>", over("example.com/a?b=1"), "<p><a target=\"_blank\" rel=\"noopener noreferrer\" href=\"https://example.com/a?b=1\">word</a></p>"],
    ["file name pasted over text", "<p>word</p>", over("report.pdf"), "<p>report.pdf</p>"],
    ["address with a full stop pasted over text", "<p>word</p>", over("https://a.com."), "<p><a target=\"_blank\" rel=\"noopener noreferrer\" href=\"https://a.com\">https://a.com</a>.</p>"],
  ]);
});

describe("paste and copy", () => {
  // prettier-ignore
  run([
    ["plain lines", "<p></p>", (p) => p.paste({ text: "one\ntwo\n\nthree" }), "<p>one</p><p>two</p><p>three</p>"],
    ["bold from Google Docs", "<p></p>", (p) => p.paste({ html: '<b style="font-weight:normal;" id="docs-internal-guid-1"><p><span style="font-weight:400">plain</span><span style="font-weight:700"> bold</span></p></b>', text: "x" }), "<p>plain<strong> bold</strong></p>"],
    ["a list from Word", "<p></p>", (p) => p.paste({ html: '<html><body><!--StartFragment--><ul><li class="MsoListParagraph"><span>one</span></li><li><b>two</b></li></ul><!--EndFragment--></body></html>', text: "x" }), "<ul><li><p>one</p></li><li><p><strong>two</strong></p></li></ul><p></p>"],
    ["a table and an image", "<p></p>", (p) => p.paste({ html: '<table><tr><td>a</td><td>b</td></tr></table><img src="x.png">', text: "x" }), "<p>ab</p>"],
    ["into the middle of a word", "<p>word</p>", async (p) => { await p.select(["word", 2]); await p.paste({ text: "X" }); }, "<p>woXrd</p>"],
    ["text into bold", "<p><strong>word</strong></p>", async (p) => { await p.select(["word", 2]); await p.paste({ text: "X" }); }, "<p><strong>woXrd</strong></p>"],
    ["lines into code", "<pre><code>ab</code></pre><p>z</p>", async (p) => { await p.select(["ab", 1]); await p.paste({ text: "x\ny" }); }, "<pre><code>ax\nyb</code></pre><p>z</p>"],
  ]);

  it("copies plain text with a blank line between blocks", async () => {
    const page = await openEditor({
      defaultValue: "<h2>one</h2><p>two<br>three</p><p>four</p>",
    });
    await page.select(["one", 0], ["four", 4]);
    expect(page.copyText()).toBe("one\n\ntwo\nthree\n\nfour");
  });
});

describe("the value", () => {
  it.each([
    ["nothing", "", ""],
    ["a space", "<p> </p>", ""],
    ["an empty list", "<ul><li></li></ul>", ""],
    ["a fixed space", "<p>&nbsp;</p>", "<p>&nbsp;</p>"],
    ["a rule", "<hr>", "<hr>"],
    ["a line break", "<p><br></p>", "<p><br></p>"],
  ])("of %s", async (_name, html, expected) => {
    const page = await openEditor({ defaultValue: html });
    expect(page.html()).toBe(expected);
  });

  it("counts a typed space as text", async () => {
    const page = await openEditor();
    await page.select(["p"]);
    await page.type(" ");
    expect(page.html()).toBe("<p> </p>");
  });

  it("can be undone after a new one from outside", async () => {
    const page = await openEditor({ value: "<p>first</p>" });
    await page.setProps({ value: "<p>second</p>" });
    expect(page.html()).toBe("<p>second</p>");
    expect(page.onChange).not.toHaveBeenCalled();
    await page.click("Undo");
    expect(page.html()).toBe("<p>first</p>");
  });

  it("keeps the cursor when it echoes what was sent", async () => {
    const page = await openEditor({ value: "<p>ab</p>" });
    await page.select(["ab", 1]);
    await page.type("x");
    await page.setProps({ value: page.onChange.mock.lastCall?.[0] });
    await page.type("y");
    expect(page.html()).toBe("<p>axyb</p>");
  });
});

it("has a tab stop only while it can be edited", async () => {
  const page = await openEditor({ defaultValue: "<p>a</p>" });
  expect(page.area).toHaveAttribute("tabindex", "0");
  await page.setProps({ disabled: true });
  expect(page.area).not.toHaveAttribute("tabindex");
});

it("does not follow a link that is clicked", async () => {
  const page = await openEditor({ defaultValue: `<p>${LINK}x</a></p>` });
  const event = new MouseEvent("click", { bubbles: true, cancelable: true });
  const open = jest.spyOn(window, "open").mockImplementation(() => null);
  page.area.querySelector("a")?.dispatchEvent(event);
  expect(open).not.toHaveBeenCalled();
});

describe("HTML in and out", () => {
  // prettier-ignore
  it.each([
    ["", ""],
    ["<p>a</p>", "<p>a</p>"],
    ["<h2>Title</h2>", "<h2>Title</h2>"],
    ["<h1>One</h1><h4>Four</h4>", "<p>One</p><p>Four</p>"],
    ["<p>a<br>b</p>", "<p>a<br>b</p>"],
    ["<ul><li>x</li><li><p>y</p><ol start='3' type='a'><li>z</li></ol></li></ul>", "<ul><li><p>x</p></li><li><p>y</p><ol start=\"3\" type=\"a\"><li><p>z</p></li></ol></li></ul>"],
    ["<blockquote>q</blockquote>", "<blockquote><p>q</p></blockquote>"],
    ["<p><b>b</b><i>i</i><u>u</u><del>d</del><code>c</code></p>", "<p><strong>b</strong><em>i</em><u>u</u><s>d</s><code>c</code></p>"],
    ["<p><strong><em><u><s><a href='https://a.b'>x</a></s></u></em></strong></p>", "<p><a target=\"_blank\" rel=\"noopener noreferrer\" href=\"https://a.b\"><strong><em><s><u>x</u></s></em></strong></a></p>"],
    ["<p><a href='javascript:alert(1)'>bad</a> <a href='/rel'>rel</a> <a href='mailto:a@b.c' title='t'>m</a></p>", "<p>bad rel <a target=\"_blank\" rel=\"noopener noreferrer\" href=\"mailto:a@b.c\" title=\"t\">m</a></p>"],
    ["<pre><code class='language-js'>a\n  b</code></pre>", "<pre><code class=\"language-js\">a\n  b</code></pre>"],
    ["<p>a</p><hr><p>b</p>", "<p>a</p><hr><p>b</p>"],
    ["<p><img src='x'></p>", ""],
    ["<table><tr><td>c1</td><td>c2</td></tr></table>", "<p>c1c2</p>"],
    ["<p style='font-weight:700;text-align:center'>s</p>", "<p><strong>s</strong></p>"],
    ["<p><span style='font-weight:700;text-decoration:underline line-through'>s</span></p>", "<p><strong><s><u>s</u></s></strong></p>"],
    ["<p>a  b&nbsp; c &amp; &lt;d&gt; é</p>", "<p>a b&nbsp; c &amp; &lt;d&gt; é</p>"],
    ["<div>loose <b>text</b></div>tail", "<p>loose <strong>text</strong></p><p>tail</p>"],
    ["<ol><li><h2>h</h2></li></ol>", "<ol><li><p></p></li></ol><h2>h</h2>"],
    ["<ul></ul><p></p><p>x</p><p></p>", "<ul><li><p></p></li></ul><p></p><p>x</p><p></p>"],
    ["<p>a</p>\n<p>b</p>\n", "<p>a</p><p>b</p>"],
    ["<ul>\n  <li>x</li>\n  <li> y </li>\n</ul>", "<ul><li><p>x</p></li><li><p>y</p></li></ul>"],
    ["<p>a <b>b</b> <i>c</i></p>", "<p>a <strong>b</strong> <em>c</em></p>"],
    ["<p>one\n two</p>", "<p>one two</p>"],
    ["<blockquote>\n <p>q</p>\n</blockquote>", "<blockquote><p>q</p></blockquote>"],
    ["<p><a href='https://a.b' target='_self' rel='x' class='btn'>x</a></p>", "<p><a target=\"_self\" rel=\"x\" class=\"btn\" href=\"https://a.b\">x</a></p>"],
    ["<p><a href='https://a.b' target='_blank' rel='noopener noreferrer'>x</a></p>", "<p><a target=\"_blank\" rel=\"noopener noreferrer\" href=\"https://a.b\">x</a></p>"],
    ["<ol style='list-style-type:lower-roman'><li>a</li></ol>", "<ol type=\"i\"><li><p>a</p></li></ol>"],
    ["<ol type='1'><li>a</li></ol>", "<ol><li><p>a</p></li></ol>"],
    ["<ol start=''><li>a</li></ol>", "<ol start=\"NaN\"><li><p>a</p></li></ol>"],
    ["<p><strong>a<span style='font-weight:400'>b</span></strong></p>", "<p><strong>a</strong>b</p>"],
    ["<p><b style='font-weight:normal'>a</b><i style='font-style:normal'>c</i></p>", "<p>ac</p>"],
    ["<p><em>a<span style='font-style:normal'>b</span></em></p>", "<p><em>a</em>b</p>"],
    ["<pre><code>a\n\nb</code></pre>", "<pre><code>a\n\nb</code></pre>"],
    ["<pre><code class='x language-ts'>a</code></pre>", "<pre><code class=\"language-ts\">a</code></pre>"],
    ["<p><code><b>x</b></code></p>", "<p><code>x</code></p>"],
    ["<p>a<br></p>", "<p>a<br></p>"],
    ["<p><u><a href='https://a.b'><b>x</b></a></u></p>", "<p><a target=\"_blank\" rel=\"noopener noreferrer\" href=\"https://a.b\"><strong><u>x</u></strong></a></p>"],
    ["<hr>", "<hr>"],
    ["<p> </p>", ""],
    ["<p><br></p>", "<p><br></p>"],
    ["<ul><li></li></ul>", ""],
  ])("%j", async (html, expected) => {
    const page = await openEditor({ defaultValue: html });
    expect(page.html()).toBe(expected);
  });
});
