# RichTextEditor without TipTap

Status: proposed, waits for approval. Replaces the engine decision in
[2026-12-14-rich-text-editor.md](2026-12-14-rich-text-editor.md); the rest of that plan stands.

## Goal

Take the three `@tiptap/*` packages out of the library and keep `RichTextEditor` as it is for the apps.

Acceptance:

- No `@tiptap/*` and no `linkifyjs` in `package.json`, `src` or `pnpm-lock.yaml`.
- The same import path, props, labels, toolbar and accessibility. No app changes its code.
- The same HTML out for the same HTML in, for everything the editor supports.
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
| Packages installed | 45 | 12 | 29 |
| Direct dependencies | 3 | 8 | about 8 |
| HTML for `<p>a <strong>b</strong></p>` | the same | the same | `<p><span style="white-space: pre-wrap;">a </span><b><strong style="white-space: pre-wrap;">b</strong></b></p>` |
| Licence | MIT | MIT | MIT |

- The ProseMirror number holds the modules this plan uses, before our own code (a few KB more).
- 12 = the 8 below, plus `prosemirror-transform`, `orderedmap`, `rope-sequence` and `w3c-keyname`. All 12 are in our
  lockfile already, through TipTap, and nothing else in it needs them.
- HTML: a trial schema on plain ProseMirror and the current TipTap setup were given the same 20 samples (nested lists, a
  numbered list with `start` and `type`, marks from tags and from styles, unsafe and relative links, code, rules,
  images, a table, empty paragraphs, loose text). Both wrote the same HTML 20 of 20 times, in jsdom. This compares
  loading and writing, not typing.

## Approach

```mermaid
flowchart LR
  A["App: value, onChange, name"] --> R["rich-text-editor.tsx<br/>props, toolbar, link form"]
  R --> E["rich-text-engine.internal.ts<br/>schema, keys, typing rules"]
  E --> P["prosemirror-*"]
```

1. **Pin today's behaviour first.** Before touching the engine, add tests that run against TipTap and must pass
   unchanged afterwards: the 20 HTML samples with their expected output written out, each shortcut, each typing rule,
   paste, undo steps. Tests reach the editor through the page (keys, clipboard events, the DOM selection), not through
   TipTap's `editor` object; the present tests that use that object are moved to the same helpers.
2. **The engine**, `src/custom/rich-text-engine.internal.ts` (built, not a public export): the schema, reading and
   writing HTML, the plugins, the commands and one function that says which buttons are on.
3. **The component** makes an `EditorView` in an effect and destroys it on unmount (also under Strict Mode's double
   mount). The toolbar reads the state through `useSyncExternalStore`, with a snapshot that keeps its identity while
   nothing it shows changed, so typing does not redraw the toolbar. The server render and first render show `fallback`,
   as now.
4. **Docs and packages**: remove TipTap, add the eight packages at the versions the lockfile has now, update
   `docs/components/rich-text-editor.md`, the changelog note in the PR and the older plan's status line.

### What must stay the same

TipTap's starter kit switches these on by itself, so each is listed here to be kept on purpose.

| Behaviour | How |
| --- | --- |
| Marks: Mod+B, I, U, E, Mod+Shift+S | `toggleMark` |
| Blocks: Mod+Alt+2 and 3 (headings), Mod+Shift+7 and 8 (lists), Mod+Shift+B (quote), Mod+Alt+C (code) | `setBlockType`, `wrapIn`, `wrapInList`; a second press takes it off |
| Enter, Tab and Shift+Tab in lists; Backspace at the start of an item | `splitListItem`, `sinkListItem`, `liftListItem` |
| Shift+Enter and Mod+Enter | line break |
| Undo and redo: Mod+Z, Mod+Shift+Z, Mod+Y | `prosemirror-history` |
| Typing `## `, `- `, `1. `, `> `, three backticks, `---` | `prosemirror-inputrules` |
| Typing `**bold**`, `*italic*`, `~~strike~~`, `` `code` `` | our own rule: `prosemirror-inputrules` has none for marks |
| Pasting an address over selected text makes a link | a paste handler |
| Typed and pasted addresses become links | our own rule, see Decisions |
| Only `http`, `https` and `mailto` links, on load, paste, typing and in the form | one check in the schema, used everywhere |
| An empty paragraph after a list, quote or code at the end, so the cursor can leave it | a small plugin |
| A click on a link while editing does not follow it | no handler; tested |
| `value` from outside: no `onChange`, no jump of the cursor when it echoes what was sent | as now, with one transaction |
| The base style (`white-space: pre-wrap` and the like), which TipTap adds with a `<style>` element | classes on the editable area, so nothing is injected and a strict CSP needs no nonce |

## OSS used

`prosemirror-model`, `-state`, `-view`, `-commands`, `-keymap`, `-history`, `-inputrules` and `-schema-list` (MIT,
https://prosemirror.net/docs/ref/). The names in the table above were checked in the installed packages'
`dist/index.d.ts`. `prosemirror-view` has the engine's hard part: selection, input methods, mobile keyboards, paste.
The toolbar, popover and inputs are the library's own, unchanged. The tech radar has no entry for TipTap or
ProseMirror; the build's PR proposes one for ProseMirror (`trial`).

## Custom code

Needs approval. About 350 lines replace TipTap's packages; the toolbar and the link form stay.

| Piece | Lines, about | Why not OSS |
| --- | --- | --- |
| Schema: 10 nodes and 6 marks with their HTML | 120 | `prosemirror-schema-basic` and `-schema-list` write other HTML: no underline or strikethrough, no `rel` or `target` on links, headings 1 to 6 |
| Commands and "is it on" for the toolbar, toggling lists and quotes | 90 | ProseMirror's commands put on; they do not toggle blocks |
| Rules for marks, links while typing and pasting | 80 | none in ProseMirror's packages; TipTap's are what we take out |
| The view in React and the toolbar's state | 60 | the React wrappers (`@handlewithcare/react-prosemirror` and others) are one more dependency for 60 lines |

## Files

- Add `src/custom/rich-text-engine.internal.ts`, `src/test/rich-text-engine.test.ts` and this plan.
- Change `src/custom/rich-text-editor.tsx`, `src/test/rich-text-editor.test.tsx`,
  `docs/components/rich-text-editor.md`, `docs/plans/2026-12-14-rich-text-editor.md`, `package.json`, `pnpm-lock.yaml`.
- Delete nothing. No new public export, so the exports maps do not change.

## Risks

| Risk | Likelihood | Handling |
| --- | --- | --- |
| A small typing habit is lost | medium | step 1 pins behaviour before the change; the table above is the checklist |
| Saved HTML changes | low | 20 samples matched; they become tests |
| An unsafe link gets in | low | one check in the schema covers load, paste and typing; `HtmlContent` still sanitizes |
| Two copies of `prosemirror-model` in an app that also uses ProseMirror | low | caret ranges, as TipTap has now; the docs name `pnpm dedupe` |
| Phones and input methods (Turkish, accents) | low | the same `prosemirror-view` as today; checked by hand |
| We maintain about 350 lines | certain | the price of leaving TipTap; the editor's scope is small and closed |

Rollback: revert the PR. Stored HTML is the same with both engines.

## Verification

- `pnpm lint`, `pnpm type-check`, `pnpm test`, `pnpm build`, gitleaks.
- The pinned tests pass on TipTap before the change and, not edited, on ProseMirror after it.
- In a real browser, since jsdom has no layout: every row of the table, light and dark, English and passed-in labels,
  phone width, toolbar by keyboard, Strict Mode, a form post.
- The packed library installed in an empty folder brings no `@tiptap/*`.
- Not possible here: a real iPhone or Android keyboard, and the planned app, which does not use the editor yet.

## Decisions

| Decision | Options | Cost |
| --- | --- | --- |
| Engine | **A. ProseMirror directly** · B. Lexical · C. delete the editor | A: about 350 lines of ours, 33 packages fewer, half the download, the same HTML. B: a new engine, a slightly larger download, and different HTML in stored texts. C: no code, but the planned app has no editor |
| Links while typing | **A. only full addresses: `https://…`, `www.…`, an email address** · B. also bare names such as `example.com` | A: about 40 lines; `example.com` is linked with the Link button. B: needs a list of domain endings (`linkifyjs`, one more package), and turns `readme.md` into a link |

## Release

A minor release with a changelog line under Changed (engine, the bare-name links). It can go out with the next daily
release. Apps do nothing but update.
