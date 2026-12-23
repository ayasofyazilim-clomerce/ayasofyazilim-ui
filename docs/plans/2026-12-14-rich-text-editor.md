# RichTextEditor: an HTML editor on TipTap

Status: the engine was replaced on 2026-12-23, see
[2026-12-23-rich-text-editor-without-tiptap.md](2026-12-23-rich-text-editor-without-tiptap.md); the rest stands.

## Goal

An editor for rich text that an app stores as HTML (a document's sections, a notice):

- headings, bold, italic, underline, strikethrough, lists, quotes and links, with undo and redo; no images;
- a toolbar made of the library's own controls, with every text as a prop with an English default;
- HTML in and out, in a hidden input for a form post or through `value` and `onChange`;
- the same prose styles as `HtmlContent`, which shows what it writes.

Acceptance:

- Keyboard: one Tab stop for the toolbar with arrow keys inside, TipTap's shortcuts in the text.
- No `javascript:` link can be added or kept; a server render shows a fallback.
- Light and dark through the theme tokens.

## Context

- The app that needs it edits document sections stored as HTML. TipTap and the custom code were approved in its
  screen plan on 2026-12-14, with the editor built in this library.
- Nothing in the library edits rich text today. `HtmlContent` (`custom/html-content`) shows HTML and exports its prose
  styles for an editor.
- TipTap is not on the org's tech radar; the PR proposes a `trial` entry (MIT; last release 2026-12-07; React 17 to
  19 peer).

## Approach

One module, `src/custom/rich-text-editor.tsx`, a client component:

1. `useEditor` with `StarterKit` (headings 2 and 3; its Link with `openOnClick: false`, `isAllowedUri` for http,
   https and mailto, and `rel="noopener noreferrer"`), `immediatelyRender: false` and
   `shouldRerenderOnTransaction: false`.
2. The toolbar: Radix `Toolbar` (roving focus) with buttons in the `Toggle` look; `useEditorState` gives each its
   `aria-pressed` and undo and redo their `can()`.
3. The link form in the library's `Popover`, anchored to the toolbar, with an `Input` and its error text.
4. `value` changes from outside reach the editor with `setContent(…, { emitUpdate: false })`, unless they echo the
   last change it sent.

## OSS used

| Need | From |
| --- | --- |
| Editing | `@tiptap/react` (`useEditor`, `EditorContent`, `useEditorState`), `@tiptap/starter-kit` 3.x (with Link, Underline and UndoRedo), `@tiptap/pm` (https://tiptap.dev/docs/editor/getting-started/install/nextjs) |
| Toolbar focus | `radix-ui` `Toolbar` |
| Controls | `components/toggle` (`toggleVariants`), `components/popover`, `components/input`, `components/button`, `components/skeleton` |
| Prose styles | `custom/html-content` `htmlContentClassName` |
| Icons | `lucide-react` |

## Custom code

| Piece | Size | Why not OSS |
| --- | --- | --- |
| The toolbar, the link form and the value wiring | ~450 lines | TipTap is headless: it ships no toolbar. TipTap's own UI templates are a copy-in scaffold with their own styles and a paid tier; a toolbar from the library's controls keeps the look and the labels |

## Files

- Add `src/custom/rich-text-editor.tsx`, `src/test/rich-text-editor.test.tsx`, `docs/components/rich-text-editor.md`,
  this plan.
- Change `package.json` (the three TipTap packages and the exports maps), `pnpm-lock.yaml` and `README.md`.

## Risks

| Risk | Likelihood | Handling |
| --- | --- | --- |
| Unsafe HTML stored through the editor | medium | the editor drops what its schema lacks and refuses `javascript:` links, but the HTML is user input: it is shown only through `HtmlContent` |
| Bundle size (ProseMirror) | certain | a subpath export of its own: only apps that import it pay for it |
| TipTap packages drift apart | low | all three at the same version range; Renovate groups them |
| Old HTML has tags the editor lacks (images, tables) | medium | they are dropped on load; the docs say so |

## Verification

`pnpm lint`, `pnpm type-check`, `pnpm test`, `pnpm build`, gitleaks; tests for the server render, the toolbar's names
and labels passed in, bold from the toolbar with `aria-pressed`, the hidden input (and "" when empty), a link with
`https://` added, a `javascript:` link refused and dropped, images dropped, disabled, a new `value` without an echo,
and the editable area's id and ARIA. Checked in the consuming app in light and dark when it adopts the editor.

## Decisions

| Decision | Options | Cost |
| --- | --- | --- |
| Editor | **A. TipTap** (approved) · B. Lexical · C. a `textarea` with Markdown | A: three packages; B: its own HTML import and export to write; C: the stored HTML would change shape |
| Toolbar | **A. the library's controls** · B. TipTap's UI templates | A: ~250 lines here; B: a second look and copied code |
