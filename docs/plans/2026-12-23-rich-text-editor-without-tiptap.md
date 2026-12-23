# RichTextEditor without TipTap

Status: proposed, waits for approval. Replaces the engine decision in
[2026-12-14-rich-text-editor.md](2026-12-14-rich-text-editor.md); the rest of that plan stands.

## Goal

Take the three `@tiptap/*` packages out of the library and keep `RichTextEditor` as it is for the apps.

Acceptance:

- No `@tiptap/*` and no `linkifyjs` in `package.json`, `src` or `pnpm-lock.yaml`.
- The same import path, props, labels, toolbar and accessibility. No app changes its code.
- The same HTML out for the same HTML in, for everything the editor supports.
- The same editing, except what "Left out or changed on purpose" lists.
- Every package comes from npmjs.com, with no token and no `.npmrc` line.

## Context

- Why: earlier versions of this library used TipTap's paid packages from its private registry, which needed an
  `.npmrc` entry and broke builds. Today's three packages are public, but the owner wants TipTap gone from every
  editor, and as few dependencies as possible. Because they are in `dependencies`, every app that installs the library
  installs them, whether it uses the editor or not.
- `src/custom/rich-text-editor.tsx` is the only module that imports TipTap; its test does too.
- Use today: a code search of the organisation's main branches on 2026-12-23 found no app that imports the editor. One
  app has an approved plan to use it for text it stores as HTML, so deleting the editor would break planned work.
  Branches of the apps were not searched completely.

## Measured on 2026-12-23

TipTap is a layer over ProseMirror. Sizes are esbuild bundles, minified, without React; package counts are what gets
installed, without React.

| | TipTap 3.35 (now) | ProseMirror directly | Lexical 0.54 |
| --- | --- | --- | --- |
| Size, compressed | 130 KB | 68 KB | 139 KB |
| Packages installed | about 45 | 12 | 29 |
| Direct dependencies | 3 | 8 | about 8 |
| HTML for `<p>a <strong>b</strong></p>` | the same | the same | `<p><span style="white-space: pre-wrap;">a </span><b><strong style="white-space: pre-wrap;">b</strong></b></p>` |
| Licence | MIT | MIT | MIT |

- The ProseMirror number holds the modules this plan uses, before our own code (a few KB more).
- 12 = the 8 below, plus `prosemirror-transform`, `orderedmap`, `rope-sequence` and `w3c-keyname`. All 12 are in our
  lockfile already, through TipTap, and nothing else in it needs them.
- HTML: a trial schema on plain ProseMirror and the current TipTap setup wrote the same HTML for 20 of 20 samples. The
  plan's review then tried 22 more, and 16 matched. The other six are gaps in the trial schema, not limits of
  ProseMirror; "HTML that needs care" lists them, and the build has to match all of them.
- The trial used packages a little newer than the lockfile (`prosemirror-view` 1.45.0, locked 1.44.3).

## Approach

```mermaid
flowchart LR
  A["App: value, onChange, name"] --> R["rich-text-editor.tsx<br/>props, toolbar, link form"]
  R --> E["rich-text-engine.internal.ts<br/>schema, keys, typing rules"]
  E --> P["prosemirror-*"]
```

1. **Pin today's behaviour first.** Before touching the engine, add tests that run against TipTap and must pass
   unchanged afterwards: the 42 HTML samples and HTML paste samples with their expected output written out, and one
   test for every row under "What must stay the same". Tests reach the editor through the page (keys, clipboard
   events, the DOM selection), not through TipTap's `editor` object; the present tests that use that object are moved
   to the same helpers.
2. **The engine**, `src/custom/rich-text-engine.internal.ts` (built, not a public export): the schema, reading and
   writing HTML, the plugins, the commands and one function that says which buttons are on.
3. **The component.** An effect creates the `EditorView` detached (`new EditorView(null, …)`) and puts it in state;
   the render that follows shows the toolbar and a host `div`, whose ref callback attaches `view.dom`. Until then
   `fallback` shows, on the server too, as now. Cleanup destroys the view. When an effect runs again with the state
   kept (Strict Mode, `Activity`, Fast Refresh), the view starts from the last HTML the editor sent, not from
   `defaultValue`, so typed text stays. The toolbar reads its state through `useSyncExternalStore`: the snapshot is
   compared field by field and keeps its identity while nothing changed, and `getServerSnapshot` returns the all-off
   state. No ref is read during render.
4. **Docs and packages**: remove TipTap, add the eight packages at the versions the lockfile has now, update
   `docs/components/rich-text-editor.md`, the changelog note in the PR and the older plan's status line.

### What must stay the same

TipTap's starter kit switches these on by itself, so each is listed here to be kept on purpose. "Mod" is Ctrl or Cmd.

| Behaviour | How |
| --- | --- |
| Marks: Mod+B, I, U, E, Mod+Shift+S. On a partly bold selection, the first press makes all of it bold; the button is on only when all of it is | `toggleMark` with `removeWhenPresent: false`, and our own "is it on" |
| Marks go on after Enter, in paragraphs and lists; a link does not | `splitBlockKeepMarks`, `splitListItemKeepMarks`, without the link mark |
| Blocks: Mod+Alt+2, 3 (headings), 0 (paragraph), C (code), Mod+Shift+7, 8 (lists), B (quote); a second press takes it off, and one list type changes into the other | `setBlockType`, `wrapIn`, `wrapInList` and our own toggles |
| Lists: Enter, Tab, Shift+Tab, Backspace at the start of an item; Backspace, Delete and Tab next to a list or before a nested one | `splitListItem`, `sinkListItem`, `liftListItem`, then `baseKeymap`; where that differs from today, our own command |
| Backspace at the start of a quote lifts it; select all, then delete, leaves a plain paragraph | `lift`, our own command |
| Shift+Enter and Mod+Enter: a line break; in code they leave the block | `exitCode`, then a line break |
| Code: three Enters or ArrowDown at the end leave it, Backspace clears an empty one | our own keys |
| Undo and redo: Mod+Z, Mod+Shift+Z, Mod+Y | `prosemirror-history` |
| Typing `## `, `### `, `- `, `* `, `+ `, `1. ` (or `3. `, which starts at 3), `> `, `---`, `___ `, `*** `; three backticks or tildes, a language, then a space or Enter | `prosemirror-inputrules` |
| Typing `**bold**`, `__bold__`, `*italic*`, `_italic_`, `~~strike~~`, `` `code` `` | our own rule |
| Backspace right after a typing rule brings back what was typed | `undoInputRule` |
| Typed links: `https://a.com`, `http://…` and `mailto:…` followed by a space or Enter. Not `www.a.com`, `a@b.com` or `example.com`, and not an address with a full stop or comma after it | our own rule |
| Pasted text: addresses with `http(s)://` become links. An address pasted over selected text links it, with `https://` or `mailto:` added to a bare one | our own paste handler |
| Typing at a link's end extends it; a space ends it; ArrowRight at the end leaves it | the mark is `inclusive`; our own key |
| Only `http`, `https` and `mailto` links, on load, paste, typing and in the form | one check in the schema, used everywhere |
| An empty paragraph after a last block that is not a paragraph (also a heading or a rule) | a small plugin, see the next table |
| Copied plain text: a blank line between blocks, a new line for a line break | `clipboardTextSerializer` |
| `""` when there is no text and no rule or line break: `<p> </p>` and an empty list are empty, `<hr>` and `<p><br></p>` are not | our own check |
| `value` from outside: no `onChange`, no jump of the cursor when it echoes what was sent; undo can bring the earlier text back | one transaction, kept in the history |
| `tabindex="0"` while it can be edited, none when disabled; `role`, ids and ARIA as now | the view's `attributes` |
| A click on a link while editing does not follow it | tested |
| Base style: `white-space: break-spaces`, `overflow-wrap`, no ligatures, `pre-wrap` in `pre`, `.ProseMirror-separator`, and no selection or caret colour under `.ProseMirror-hideselection` | Tailwind classes and arbitrary variants on the area. Today TipTap adds a `<style>` element; without it a strict CSP needs no nonce |

### Left out or changed on purpose

| Today | After | Why |
| --- | --- | --- |
| Clicking into a text that ends in a heading, list or rule adds an empty paragraph and calls `onChange`, though nobody typed | the paragraph comes with the person's first change | a form is no longer marked as changed by a click; after a change the HTML is as today |
| Pasting plain text with Markdown signs (`**b**`, `1. one`) formats it; a paste from VS Code becomes a code block | it pastes as text; HTML pastes keep their format | about 100 lines for people who write Markdown |
| A line shows where dragged text will land; a blinking bar can stand before a rule or code block that has no text beside it | neither shows; dragging still works, and Enter on a selected rule adds a paragraph | two more direct dependencies |
| Pasting `ftp://a.com` over selected text makes a link with an empty address | the text is not linked | a fault today |
| The area has the class `tiptap` | it does not; `ProseMirror` stays | no app should style it; the changelog says so |

### HTML that needs care

| Input | Has to give |
| --- | --- |
| `<b style="font-weight:normal">a</b>`, which Google Docs puts around everything it copies | plain text |
| `<span style="font-weight:400">` in `<strong>`; `font-style:normal` in `<em>` | not bold; not italic |
| `<ol type="1">` · `<ol style="list-style-type:lower-roman">` | `<ol>` · `<ol type="i">` |
| a stored link with its own `target`, `rel` or `class` | kept, as today; new links get `_blank` and `noopener noreferrer` |

## OSS used

`prosemirror-model`, `-state`, `-view`, `-commands`, `-keymap`, `-history`, `-inputrules` and `-schema-list` (MIT,
https://prosemirror.net/docs/ref/). The names in the table above were checked in the installed packages'
`dist/index.d.ts`. `prosemirror-view` has the engine's hard part: selection, input methods, mobile keyboards, paste.
The toolbar, popover and inputs are the library's own, unchanged. The tech radar has no entry for TipTap or
ProseMirror; the build's PR proposes one for ProseMirror (`trial`).

Also looked at, from their npm entries on 2026-12-23:

| Option | Why not |
| --- | --- |
| `prosemirror-example-setup` 1.2.4 | brings a menu of its own (`prosemirror-menu`) and fixed keys; a sample by its name and aim |
| ProseKit 0.23 | a wrapper like TipTap, with packages for six frameworks |
| Quill 2.0.3 | last release in January 2025; another document model, so other stored HTML |
| `prosemirror-trailing-node`, `prosemirror-paste-rules` | last release in July 2024; each brings helper packages to save about 20 to 60 lines |
| `prosemirror-autolink` 1.0.2 | no dependencies listed, but one more package for the 30 lines that hold our link rule |

## Custom code

Needs approval. About 500 lines, an estimate, replace TipTap's packages; the toolbar and the link form stay. Keeping
everything, with nothing left out, is about 650. The build stops and asks if it goes past 600.

| Piece | Lines, about | Why not OSS |
| --- | --- | --- |
| Schema: 10 nodes, text and 6 marks, with their HTML | 140 | `prosemirror-schema-basic` and `-schema-list` write other HTML: no underline or strikethrough, no `rel` or `target` on links, headings 1 to 6 |
| Commands: toggles for marks, lists, quotes, and "is it on" | 130 | ProseMirror's block commands put on; they do not toggle or change a list's type |
| Keys for lists, code and links that differ from `baseKeymap` | 70 | none ready |
| Rules for typed marks and links, pasted links, plain-text copy | 90 | none in ProseMirror's own packages |
| The view in React, the toolbar's state, the last paragraph, "is it empty" | 70 | React wrappers for ProseMirror are one more dependency for this |

## Files

- Add `src/custom/rich-text-engine.internal.ts`, `src/test/rich-text-engine.test.ts` and this plan.
- Change `src/custom/rich-text-editor.tsx`, `src/test/rich-text-editor.test.tsx`,
  `docs/components/rich-text-editor.md`, `docs/plans/2026-12-14-rich-text-editor.md`, `package.json`,
  `pnpm-lock.yaml`.
- Delete nothing. No new public export, so the exports maps do not change.

## Risks

| Risk | Likelihood | Handling |
| --- | --- | --- |
| A small typing habit is lost | medium | step 1 pins behaviour before the change; the table above is the checklist |
| Saved HTML changes | medium | six differences are known; they and all 42 samples become tests before the change |
| An unsafe link gets in | low | one check in the schema covers load, paste and typing; `HtmlContent` still sanitizes |
| A ninth direct package, if the link rule imports `ReplaceStep` from `prosemirror-transform` | low | the rule reads the text before the cursor and needs no steps; `pnpm build` rejects an undeclared import |
| Two copies of `prosemirror-model` in an app that also uses ProseMirror | low | caret ranges, as TipTap has now; the docs name `pnpm dedupe` |
| Phones and input methods (Turkish, accents) | low | the same `prosemirror-view` as today; checked by hand |
| We maintain about 500 lines | certain | the price of leaving TipTap; the editor's scope is small and closed |

Rollback: revert the PR. TipTap reads all HTML the new engine writes; the samples check it.

## Verification

- `pnpm lint`, `pnpm type-check`, `pnpm test`, `pnpm build`, gitleaks.
- The pinned tests pass on TipTap before the change and, not edited, on ProseMirror after it.
- In jsdom: the present `Range` stubs, a short wait after the DOM selection is set, and paste as an `Event` with a
  `clipboardData` property (there is no `ClipboardEvent`).
- In a real browser, since jsdom has no layout: every row of the tables, ArrowDown and dragging among them, light and
  dark, English and passed-in labels, phone width, toolbar by keyboard, Strict Mode, a form post.
- The packed library installed in an empty folder brings no `@tiptap/*`.
- Not possible here: a real iPhone or Android keyboard, and the planned app, which does not use the editor yet.

## Decisions

| Decision | Options | Cost |
| --- | --- | --- |
| Engine | **A. ProseMirror directly** · B. Lexical · C. delete the editor | A: about 500 lines of ours, about 33 packages fewer, half the download, the same HTML. B: a new engine, a slightly larger download, and different HTML in stored texts. C: no code, but the planned app has no editor |
| How much to keep | **A. all but the table "Left out or changed on purpose"** · B. everything | A: about 500 lines, 8 direct packages. B: about 650 lines, 10 direct packages |

Links while typing stay exactly as they are, so there is nothing to decide there.

## Release

A minor release with an entry under Changed: the engine, and each row of "Left out or changed on purpose". It can go
out with the next daily release. Apps do nothing but update.
