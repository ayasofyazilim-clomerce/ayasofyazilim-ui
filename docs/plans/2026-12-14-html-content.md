# HtmlContent: HTML from a source you don't control, sanitized

## Goal

A way to show rich text that comes from an API as HTML (a document's text, a notice, a description), safely and in
the library's look:

- scripts, event handlers, `javascript:` links, forms, inline styles, classes, ids and SVG never reach the page;
- links open in a new tab with `rel="noopener noreferrer"`, except links within the content (`#section`);
- headings, lists, links, quotes, code and tables in prose styles from the theme's tokens, which a rich text editor
  can share;
- no text of its own, so nothing to translate; the server render shows a fallback the app passes in.

Acceptance:

- No input reaches the page unsanitized, on the server render either.
- Light and dark through the theme tokens.

## Context

- The app that needs it shows document texts and revision texts as HTML from its API. The custom code and DOMPurify
  were approved in its screen plan on 2026-12-14, with the component built in this library.
- Nothing in the library sanitizes HTML today. The one `dangerouslySetInnerHTML` (`components/chart.tsx`) writes CSS
  the library builds itself.
- DOMPurify is not on the org's tech radar; the PR proposes a `trial` entry (licence MPL-2.0 OR Apache-2.0, used
  under Apache-2.0; last release 2026-12-02; maintained by cure53).

## Approach

One module, `src/custom/html-content.tsx`, a client component:

1. `sanitizeHtml(html, options)`: DOMPurify on an instance of its own (`DOMPurify(window)`), so the app's other
   DOMPurify users keep their settings, with `USE_PROFILES: { html: true }` plus `FORBID_TAGS` and `FORBID_ATTR`.
   It returns a fragment, and the links get `target` and `rel` there. Without a DOM it returns `undefined`, never
   the input.
2. `HtmlContent`: on the server render and while hydrating it shows `fallback`; once mounted it shows the sanitized
   HTML. `useSyncExternalStore` tells the two apart without an effect.
3. `htmlContentClassName`: the prose styles as Tailwind child selectors on theme tokens, exported for an editor.

## OSS used

| Need | From |
| --- | --- |
| Sanitizing | `dompurify` 3.5.1: `USE_PROFILES`, `FORBID_TAGS`, `FORBID_ATTR`, `RETURN_DOM_FRAGMENT`, `isSupported` (README, "Can I configure DOMPurify?") |
| Server or browser | React's `useSyncExternalStore` with a server snapshot |
| Class merging | `lib/utils` `cn` |

## Custom code

| Piece | Size | Why not OSS |
| --- | --- | --- |
| The component, the sanitizer settings and the prose styles | ~170 lines | DOMPurify does the sanitizing; what is left is the settings and the server-render rule. `@tailwindcss/typography` would give prose styles, but it is a plugin in the CSS consumers import and a second new dependency; child selectors on tokens need neither |

## Files

- Add `src/custom/html-content.tsx`, `src/test/html-content.test.tsx`, `src/test/html-content-server.test.tsx`,
  `docs/components/html-content.md`, this plan.
- Change `package.json` (`dompurify` and the exports maps), `pnpm-lock.yaml` and `README.md` (the docs link).

## Risks

| Risk | Likelihood | Handling |
| --- | --- | --- |
| The server render sends unsanitized HTML | high without care | sanitized only after mount; a test without a DOM proves the server render has the fallback only |
| A DOMPurify bypass | low | follow DOMPurify releases (Renovate); the settings also drop forms, styles and SVG |
| The text appears just after hydration | certain | the app passes a skeleton as `fallback`; the docs say so |
| The app's own DOMPurify changes | none | an instance of its own, no hooks |

## Verification

`pnpm lint`, `pnpm type-check`, `pnpm test`, `pnpm build`, gitleaks; tests for scripts, handlers, `javascript:`
links, forms, styles, classes, ids and SVG removed; links in a new tab with `rel`, and links within the content kept;
prose classes, `unstyled` and `className`; a new `html`; the app's own DOMPurify untouched; and, without a DOM, only
the fallback. Checked in the consuming app in light and dark when it adopts the component.

## Decisions

| Decision | Options | Cost |
| --- | --- | --- |
| Where it sanitizes | **A. in the browser, fallback on the server** · B. `isomorphic-dompurify` (jsdom on the server) · C. the app sanitizes | A: text after hydration; B: jsdom as a second dependency, and the server DOM becomes part of what must be safe; C: every app repeats it |
| Prose styles | **A. child selectors on theme tokens** · B. `@tailwindcss/typography` | A: ~25 class strings; B: a plugin line in the CSS every consumer imports |
