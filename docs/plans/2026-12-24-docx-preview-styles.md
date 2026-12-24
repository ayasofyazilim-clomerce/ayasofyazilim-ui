# DocxPreview: keep the styles of somebody else's file away from the app

Follows the fix for links and embedded pages (#1359). Must land before a release that contains the new document viewer.
Line numbers are those of `docx-preview` 0.4.1 (`dist/docx-preview.mjs`). **(unverified)** marks what was not proven; section 9
says where it is checked. There is no `docs/adr/` in this repository.

## 1. Goal

A prepared `.docx` can change only its own preview, and opening it tells nobody.

1. Nothing in the file changes the look, the ids or the fonts of the page around the preview, or covers it, not even while
   it renders.
2. Rendering makes no request to an address from the file.
3. Normal documents keep fonts, bullets, tables, theme colours, right-to-left paragraphs, pictures and text boxes.
4. Links, in-document links, `fit`, `labels` and `onError` keep working.
5. The three small viewer items of section 7.

Not covered: what a page shows inside its own box (a fake form looks like one), and very large files.

## 2. Threats: every route, and how it is closed

"Frame" is the frame of section 3; "policy" is the CSP inside it.

| # | Route | Where | Closed by |
|---|---|---|---|
| 1 | Style values, style ids and targets as CSS text: `}` ends the rule, then any rule | `styleToString` 3866, `renderStyles` 3370 | frame: a style sheet belongs to one document |
| 2 | Numbering: level text, format, picture bullet `style`, `var()` names, on `.docx-wrapper` | `renderNumbering` 3313 | frame |
| 3 | Theme fonts and colours as custom properties, later used through `var()` | `renderTheme` 2976 | frame; policy for a hidden `url()` |
| 4 | `@font-face` with the name of the app's font | `renderFontTable` 2999 | frame: fonts are per document |
| 5 | Inline styles: colours, fonts, sizes, borders (`convertLength` 116 passes any text that ends in `pt`, `px` or `%`) | `toH` 3849, 1540, 2539 | frame; policy |
| 6 | VML `style` text as a whole, so `position: fixed` without any trick | 1302, 3743 | frame: `fixed` is fixed to the frame |
| 7 | Symbol font | 1947, 3653 | frame |
| 8 | SVG attributes `fill` and `stroke`, which take `url(…)` | 1305, 1346, 3759 | policy |
| 9 | **The app's own classes.** `escapeClassName` (41) replaces spaces and dots, not tabs: a style named `x&#9;fixed&#9;inset-0&#9;z-50` gives an element the app's Tailwind classes. No CSS is involved | `toH` 3851 | frame: the app's sheet is not in it |
| 10 | **Ids.** A bookmark name becomes an `id` in the app's page and can shadow the app's (`label for`, `aria-labelledby`, `window.<name>`) | 3673, 3684 | frame: ids are per document |
| 11 | Requests from CSS: `@import`, `url()`, `image-set()`, cursors, masks, filters, font sources | through 1-8 | policy: `default-src 'none'`, only `data:` pictures and fonts |
| 12 | Pictures with a web address | `getPathById` 1235 looks the path up in the zip | already closed: not found, never fetched. `src` becomes the text `null`, so the browser asks **the app's own server** for `null`; nobody outside learns of it |
| 13 | Embedded web pages (`altChunk`) | 3594 | scripts and ordinary requests closed (#1359); still in their own `sandbox=""` frame, now inside this one. **Open today:** `<link rel="preconnect">` makes Chromium connect to the sender's address (measured); a CSP does not govern it. Closed here by cleaning the page's HTML, see section 3 |
| 14 | Links | 3541 | already closed (#1359); see `target` in section 3 |

Elements are made by the app's document but are not attached to it. A detached `<style>` applies nothing and inline styles
load nothing until layout. They first get attached inside the frame (`renderAsync` 3994-4004).

## 3. The choice: A, a same-origin frame with a policy of its own

| | A. Frame (**recommended**) | B. Clean the CSS in `h` | C. Shadow DOM | D. OSS sanitizer |
|---|---|---|---|---|
| Style rules (1-3) | closed by the browser | our allow-list of selectors, at-rules and properties | closed, except `:host` | not covered |
| Font names (4) | closed | rename each font and every use of it | closed, but embedded fonts are lost | no |
| Classes and ids (9, 10) | closed | separate code for each | classes closed, ids closed | no |
| Requests (11) | closed by CSP | our code; `var()` can carry an escaped `url` | open | no |
| `position: fixed` | closed | `contain: layout paint` on the container | needs `contain` too | no |
| Keyboard, dialogs | some events must be passed on; focus order needs care | as today | mostly as today | as today |
| Own code (estimate) | about 80 lines | about 250, to check at each `docx-preview` update | about 100, plus B's address filter | B's code in hooks |
| Testable in jsdom | mostly | poorly: jsdom 26.1 has no `replaceSync` | partly | poorly |

**Why A:** the browser enforces the border and we don't have to know every CSS feature. B must be right about each one, now
and later, and routes 9 and 10 show that CSS is not the only way out. `@scope` could shorten B, but MDN calls it Baseline
only since March 2026.

**D, checked:** DOMPurify (`^3.5.1`, already a dependency) allows CSS and does not say it cleans it. Its own
[CSS demo](https://github.com/cure53/DOMPurify/blob/main/demos/hooks-sanitize-css-demo.html) is a hook with a property list:
it drops every at-rule and all SVG, and lets `background: url(https://…)` through. No other sanitizer was examined.

**How it works**

- `createDocxFrame()` makes a plain `<iframe>` whose document has the policy. **No `sandbox` attribute.** The policy blocks
  every script by itself (`default-src 'none'` covers script elements, `on…` attributes and `javascript:` links; proven in
  section 3a), and a script-free sandbox is what WebKit bug [218086](https://bugs.webkit.org/show_bug.cgi?id=218086)
  is about: there the app's own listeners do not run in the frame. `sandbox` with both `allow-scripts` and
  `allow-same-origin` would add no border and a console warning. Compared with today, when the document is in the app's own
  page with the app's own policy or none, this is stricter in every case. Embedded pages keep `sandbox=""`.
- `srcdoc` is the existing `LOCKED_PAGE_POLICY` with `form-action 'none'` added (`default-src` does not cover it), then `<base href="about:srcdoc">` and a small `<style>` in the head: no
  body margin, `overflow: hidden`. Without that `base`, `#part2` resolves against the app's address and would load the app
  inside the frame ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe)).
- After the frame's `load`, `renderAsync` gets the frame's `body` as its container. The policy is then already in force.
  No `contentDocument` is an error, never a fallback to the app's page.
- If the frame is removed before its `load`, the event never comes: the cleanup abandons that render.
- One new frame per render, hidden (`visibility`, not `display`) until ready. It is never moved: moving a frame reloads it.
  This replaces the staging node; a stale render still touches only its own frame.
- **Size.** The body box keeps the footprint while the frame is measured at a fixed size, then both get the scaled size.
  Measuring at a fixed size stops a file with `height: 200vh` from growing the frame in a loop, and the box stops the scroll
  position from jumping. A `ResizeObserver` on `.docx-wrapper` measures again when fonts or pictures arrive late: a frame
  cuts off what the old `div` let overflow. This applies to `fit="none"` too.
- **Look.** `color-scheme: light` on the frame element, else a dark app gets an opaque white area between the pages
  ([CSS Color Adjust 2.4](https://drafts.csswg.org/css-color-adjust-1/)). The app's `lang` is copied, for hyphenation.
- **Links.** A web link gets `target="_blank"` in `makeDocxSafe`, else the site would open in the frame; the browser opens it,
  without code of ours. `mailto:` and `tel:` get no target. An in-document link needs a `click` listener, because Firefox does
  not scroll the box around the frame: on a plain click or Enter it finds the target by the raw name first, then by the
  decoded one (a stray `%` must not throw), and it **always** cancels the browser's jump, also when there is no target: an app
  whose CSP has `base-uri 'none'` switches off our `<base>`, and `#missing` would then load the app inside the preview
  (measured). It calls `scrollIntoView()`, and focuses the target (`tabindex="-1"`,
  `preventScroll`), so the next Tab goes on from there. No `instanceof`: a node can belong to either window.
- **Embedded pages** are cleaned with `DOMPurify` (already a dependency, used by `HtmlContent`) before they get their
  `sandbox=""` frame and policy: `WHOLE_DOCUMENT`, and forbidden besides its defaults: `template` and `form`, and the
  attributes `href`, `xlink:href`, `action` and `ping`. Our own removal of `<link>` would not do: review got past it with a
  `<link>` inside an inner `srcdoc` and inside a `<template>`. Checked with 3.5.1 in jsdom: `link`, `meta`, inner frames,
  `template`, `noscript` and a parser trick with `<math>` all lose the `<link>`; text, tables, `<style>`, inline styles and
  `<img>` with `data:` stay. Without links, a click cannot blank the page, as it does in Chromium under the outer policy. If
  We use an instance of our own (`DOMPurify(window)`), separate from the one of `HtmlContent`: on the shared one, an app's
  `setConfig()` or hooks would undo our options (measured in review). A hook on it removes `<!--` and `-->` from `<style>`
  text first: Word writes its styles that way, and DOMPurify drops such a sheet whole. `SAFE_FOR_XML` stays on. Lost: links,
  pictures inside an SVG, the `text` colour of an old `<body>`, a few ids such as `title`. If `isSupported` is false, it would return its input unchanged: the page is then left out. It loads with
  `docx-preview`, on demand.
- **Name.** The frame's `title` comes from a new optional label, `labels.document` (default "Document"). `DocxRenderer`
  passes `fileName`, else the viewer's `document` label.
- **Events.** The app hears nothing from inside a frame, so three events are sent again on the frame element, as copies:
  - `keydown`, **except Tab**: Escape closes a dialog and app shortcuts work. A cancelled copy cancels the original. Tab stays
    the browser's: a Radix dialog sees the frame as its last stop and would jump to the start, so links in the document could
    not be reached (measured in review).
  - `pointerdown` and `click`: a menu closes on the first, a Radix `Popover` waits for the second. The copy has no default
    action, so a link is followed once.

**What A leaves open**

- **The policy is the only thing that stops scripts** in this frame. Behind it are the filters of #1359, and `docx-preview`
  offers no way to make a script or an `on…` attribute (checked in its source, twice).
- **Real Safari** was not tested, only Playwright's WebKit.
- Animated styles in a file can keep changing the height of the preview's own box.
- Text cannot be selected across the edge of the preview. Printing the app's page may cut a long preview **(unverified)**.
- Page notes can no longer attach to an element inside the document **(unverified)**.

### 3a. Measured

Throwaway pages, 2026-12-24, on Windows: Chromium 159, Firefox 162, Playwright's WebKit 27.2. "Control" is the same page
without the policy.

| Question | Result, all three unless noted |
|---|---|
| Script element, `onerror`, `javascript:` link, with the policy and **no** `sandbox` | none ran. Control: all ran |
| Script by address | not requested. Control: requested |
| A hostile file through the real `docx-preview`: scripts, event attributes, `meta` refresh, `base`, inner frames, `object`, forms and links in an embedded page, also clicked | no script, no HTTP request, no new tab, the app's page and address unchanged |
| `<link rel="preconnect">` in an embedded page (Chromium only; no working control elsewhere) | **connects** under the policy alone |
| Requests with full addresses: `@import`, `url()` in rules and inline, `var()`, `image-set`, cursor, mask, a font in use, a picture in an embedded page | none. Control: requested |
| Rules, ids, `position: fixed` and an `@font-face` with the app's font name | stay in the frame. Control: the font rule in the app changes the app |
| The real `docx-preview` renders into the frame's `body`; VML pictures and embedded pages show | yes |
| `load` once; the parent's `ResizeObserver` sees a change inside | yes |
| Also with `frame-src 'none'` in the app's CSP | yes, measured with a `sandbox` attribute on the frame |
| The app's listeners in the frame run | yes |
| Web link with `target="_blank"`, plain and middle click | opens. WebKit's test build failed to open it in some runs, once also in the control |
| In-document link without our listener scrolls the box around | Chromium and WebKit yes, **Firefox no**; with `scrollIntoView()` yes |
| Tab through three links in a Radix dialog | all reached when Tab is not passed on (WebKit skips links, Safari's default) |
| Radix `Popover` closes on a click in the frame | only when `click` is passed on too |

Not measured: `fit` and scaling, a `200vh` file, late fonts, a dark app, `mailto:` and `tel:`, printing, touch, real Safari.

## 4. Behaviour that changes for apps

`CHANGELOG.md` is written in the release PR; these lines go in this PR's body:

- **Security:** `DocxPreview`, `DocxRenderer`: the styles, fonts, class names and bookmark names of a Word file no longer
  reach the app's page, and showing a file asks nothing from an address in it. Before, its styles could load a picture, and
  an embedded web page could make the browser connect to an address.
- **Changed:** the page is inside an `<iframe>`. App CSS for `.docx…` no longer reaches it, and a test finds its text through
  `iframe.contentDocument`, not with `screen`.
- **Changed:** web links open in a new tab. An in-document link no longer changes the app's address. Links in an embedded web
  page are plain text; before, they opened inside that page's frame.
- **Changed:** the app's fonts and Tailwind's reset no longer apply to the document (section 5).
- **Added:** `labels.document`, the accessible name of the preview.
- **Fixed:** the two viewer fixes of section 7.

CSP: no new source is expected. `srcdoc` inherits the app's policy
([CSP3 7.8](https://www.w3.org/TR/CSP3/#security-inherit-csp)), so `style-src 'unsafe-inline'`, `img-src data:` and
`font-src data:` stay needed. An app's own `frame-src 'none'` does not block the frame (section 3a).

## 5. Normal documents

Pages lose Tailwind's Preflight and the app's inherited text styles, which `docx-preview` was not written for. Compare
screenshots before and after:

| Part | Expected |
|---|---|
| Fonts | embedded and installed fonts as before. A font that only the **app** loads falls back; text without any font gets the browser's default, not the app's |
| Line height | `normal` instead of the app's 1.5 where the file sets none: some pages get shorter |
| Bullets, numbering | same rules. Footnotes and endnotes get their numbers back (Preflight hides them in `ol`) |
| Tables | same borders and widths; cells without margins in the file get the browser's 1px padding |
| Theme colours, right to left | unchanged: variables and `direction` are inside the frame |
| Pictures, floating too | Preflight's `max-width: 100%` is gone. It may hide "in front of text" pictures today, whose box is 0 wide (2126) **(unverified)** |
| Text boxes (VML) | unchanged: the `style` in the file sets their size. `getBBox` runs in the next frame and may give 0, as it can today |

## 6. Browsers and jsdom

- **Range:** the library states none; Tailwind 4 needs Chrome 111, Safari 16.4 and Firefox 128. `sandbox`, `srcdoc`, a CSP
  in `<meta>` and `ResizeObserver` are older than that. B's constructable sheets (March 2023) just fit.
- **jsdom 26.1** ignores `srcdoc` and `sandbox` (`HTMLFrameElement-impl.js`): the frame is an empty same-origin page that
  fires `load`. So Jest can prove where things land, but not the policy, `base`, sizes, focus or links.

## 7. Three small items in the same PR

1. **`role="status"` while a PDF loads.** `renderers/pdf.tsx:119` already has it; only the test is missing, because the mock
   in `document-viewer-shell.test.tsx` never shows `loading`. Add a `mockPdfLoading` switch that renders that prop, and
   expect the status with the default and with a passed label. No code change.
2. **Download name.** `source.internal.ts:240` falls back to the first candidate that looks like an extension, and the
   address is one of them: `fileData` with `/download.php` gives `Document.php`. Fix: in that fallback, use the address's
   extension unless it is one of a server page (`php`, `asp`, `aspx`, `ashx`, `jsp`, `do`, `cgi`). `/a.xlsx` and `/a.zip` keep
   theirs; `/download.php` gives `Document`.
3. **Toolbar cut off.** The toolbar is `absolute` in a root with `overflow-hidden` (`controllers.tsx:169`, `index.tsx:337`),
   so without a height the root is only as tall as a tiny file. Fix: a zero-width strut, `before:block before:content-['']`
   with `before:h-31` in the picture's flex row (3 buttons, 124px) and `before:h-53` in the PDF's (5 buttons, 212px); the
   row's `p-4` matches the toolbar's `top-4`. Not a `min-h` on the root: that would override an app's own small height.

## 8. Files, custom code and tests

| File | Change |
|---|---|
| `src/custom/docx-safety.internal.ts` | `createDocxFrame`, passing events on, the in-document link listener, `target` on links, embedded pages cleaned with `DOMPurify` |
| `src/custom/docx-preview.tsx` | the frame in place of the staging node; sizes; `labels.document` |
| `src/custom/document-viewer/renderers/docx.tsx` | passes the name |
| `src/custom/document-viewer/source.internal.ts`, `renderers/{image,pdf}.tsx` | items 2 and 3 |
| `src/test/docx-preview-styles.test.tsx` (new), `docx-preview*.test.tsx`, `document-viewer-shell.test.tsx` | tests; the old ones look inside the frame |
| `docs/components/{docx-preview,document-viewer}.md` | "Files from other people", CSP, labels, testing. The text there now, that an embedded page makes "no requests by itself" and that its links open in its frame, changes |

No new export (`*.internal.ts` is skipped by `scripts/exports.mjs`) and no new dependency.

**Custom code for approval (estimates):** frame and its head, 25 lines; passing events on, 20; the in-document link listener, 15;
sizes and late refit, 20 net. About 80 in all, plus a `DOMPurify` configuration with the hook of about 15 lines.
Checked first: `docx-preview` has no isolation option (`defaultOptions` 3963); B, C and D above.

**Jest, each failing on today's code** (real `docx-preview`, tiny files from the existing `docx()` helper, moved to a shared
test file):

- Payloads must be balanced (`red} body{display:none} z{x:y`): jsdom drops a whole sheet with a stray `}`, so an unbalanced
  one would pass on today's code. `scrollIntoView` needs a stub. The old test that expects the container to be an
  `HTMLElement` of the app's window changes.
- 1-3: a style colour, a numbering text and a theme font that each close their rule and add `body{display:none}`: the app's
  computed style stays, and no `<style>` of the file is ever in the app's document (`MutationObserver`, as in the #1359 test).
- 4: an embedded font named like the app's: no `@font-face` in `document.styleSheets`.
- 5-8: `position:fixed` and `url(https://example.com/x)` in VML, colours, a symbol font and `fill`: no such element in the
  app's document.
- 9 and 10: a style name with tabs and a bookmark called `app-root`: no such class or id in the app's document.
- 11: the frame's `srcdoc` starts with the policy, which has `default-src 'none'` and no `script-src`; embedded pages keep
  `sandbox=""`. 13: `<link rel="preconnect">` is gone from an
  embedded page: plain, inside an inner `srcdoc`, inside a `<template>`; its links have no `href`; a sheet in
  `<!-- -->` still applies; an app's `DOMPurify.setConfig()` changes nothing.
- Behaviour: the frame's name, by default and passed in; `target`; an in-document link scrolls and focuses its target, also with `%` in the name, and is cancelled when the
  target is missing; Escape
  passed on, and cancelled; **Tab not passed on**; `pointerdown` and `click` passed on, with a real `Popover`; a stale render;
  `fit`; no frame document gives the error label.
- Items 1-3. Item 1 passes today: it guards what is there. Item 3 checks classes only.

## 9. Verification

1. The checks of `AGENTS.md`, then an independent review of the plan and of the final head.
2. **Real browser** (Chromium, Firefox and WebKit, throwaway script, no new dependency), with one prepared file per route:
   - no request except the known `null` one (full addresses, a local server that counts, and a control without the policy);
     no script runs; `preconnect` with a normal Chromium profile and a server that counts connections; the app looks the same;
   - the policy is in force before the first node, `load` comes once, and an embedded page still shows;
   - in-document links scroll the box around the frame; web, mail and phone links open;
   - Escape in a dialog, Tab in and out, a menu closing, copying text, the wheel and arrow keys over the page;
   - late fonts are not cut off, a `200vh` file settles, a resize keeps the scroll position;
   - dark app, right-to-left app, 375 and 1280 px, a strict CSP (`base-uri 'none'`, `frame-src 'none'`), printing; a
     `mailto:` link when the mail handler is a web page (a second `load` means the document is gone); how a focused bookmark looks; the toolbar over a 1px picture.
3. Safari itself needs a person with a Mac or an iPhone: Escape, a web link, an in-document link. Not needed to merge.
4. Screenshots before and after of normal documents that cover every row of section 5.

## 10. Risks

| Risk | Answer |
|---|---|
| Apps' tests look for the document's text on the page | first line under Changed, with an example in the docs |
| A browser runs the parent's `ResizeObserver` differently on nodes in a frame | step 2; else measure after `fonts.ready` |
| The nested frame is blocked by `default-src 'none'` | step 2; else give the outer policy a `frame-src` that allows it |
| Forwarded events reach an app handler twice | sent once, on the frame element; the originals never leave the frame |

## 11. Decisions

- **D1. Approach.** (a) The frame, A (recommended). (b) B plus `contain`: no change for keyboard or tests, but about three
  times the code, and a missed CSS feature is a new hole.
- **D2. The custom code of section 8:** approve, or name the part to drop.

Decided here, open to change: web links open in a new tab, because replacing the app's page can lose a person's work; the
harmless `null` request (route 12) stays as it is.
