# DocxPreview: keep the styles of somebody else's file away from the app

**Decided by the user, 2026-12-24: B, clean the styles.** The document stays in the app's page, without a frame around it.

Follows the fix for links and embedded pages (#1359). Must land before a release that contains the new document viewer.
Line numbers are those of `docx-preview` 0.4.1 (`dist/docx-preview.mjs`), which is pinned exactly. **(prototype)** marks what
is not proven yet; section 9 lists what the prototype must show **before** the rest is built.

## 1. Goal

1. Nothing in a file changes the look, the ids or the fonts of the page around the preview, or covers it, and showing a file
   makes no request to an address from it.
2. Normal documents, links, `fit`, `labels`, `onError` and the keyboard work as today.
3. Fail closed: what the lists below do not name is dropped; what cannot be cleaned gives the error label.

Not covered: what a page shows inside its own box (a fake form looks like one), and very large files.

## 2. Threats, and what closes each

| # | Route | Where | Closed in |
|---|---|---|---|
| 1 | Style values, ids and targets as CSS text: `}` ends the rule, then any rule | 3866, 3370 | 4.2, 4.3 |
| 2 | Numbering: level text, format, picture bullet `style`, counter names | 3313 | 4.2, 4.3 |
| 3 | Theme fonts and colours, used later through `var()` | 2976 | 4.4 |
| 4 | `@font-face` with the name of the app's font | 2999 | 4.5 |
| 5 | Inline styles (`convertLength` 116 passes any text that ends in `pt`, `px` or `%`) | 3849 | 4.3 |
| 6 | VML `style` text as a whole, so `position: fixed` without any trick | 1302, 3743 | 4.3, 4.7 |
| 7 | Symbol font | 1947, 3653 | 4.3, 4.5 |
| 8 | SVG `fill` and `stroke`, which take `url(…)`; set **after** `h` | 1305, 1346, 3759 | 4.6 |
| 9 | **The app's own classes.** `escapeClassName` (41) keeps tabs: a style named `x&#9;fixed&#9;inset-0` puts the app's Tailwind classes on an element | 3851 | 4.6 |
| 10 | **Ids.** A bookmark can shadow the app's `label for`, `aria-labelledby` or `window.<name>` | 3673 | 4.6 |
| 11 | Requests: `@import`, `url()`, `image-set()`, cursors, masks, filters, font sources, also escaped (`\75 rl(`) | through 1-8 | 4.2-4.6 |
| 12 | Pictures with a web address | 1235 looks in the zip only | never fetched. `src` becomes `null`, so the browser asks **the app's own server** for `null`; harmless, left as it is |
| 13 | Embedded pages: `<link rel="preconnect">` connects in Chromium (measured); a CSP does not stop it | 3594 | 4.8 |
| 14 | Links | 3541 | #1359 |

## 3. Open source first

- **The browser's own parser** (chosen): no bytes, and a rule means to our cleaner what it means to the page.
- `dompurify` (installed) does not claim to clean CSS; its
  [CSS demo](https://github.com/cure53/DOMPurify/blob/main/demos/hooks-sanitize-css-demo.html) lets `background: url(https://…)`
  through. Used for embedded pages only (4.8). `docx-preview` has no isolation option (3963).
- `postcss` and `lightningcss` are in the lockfile as build tools of other packages; `css-tree` is not installed. They parse,
  they don't clean: a new runtime dependency that would still need all our lists.

**The alternative not chosen:** a same-origin frame with its own CSP. The browser would keep the border, with less code, but
keyboard and pointer events, app fonts and apps' tests would have to reach through it. Shadow DOM loses embedded fonts and does
not stop requests.

## 4. Design

### 4.1 Where: on the finished tree, before it is attached

`renderAsync` builds the nodes and attaches them in one step (3994). The package also exports its two halves: `parseAsync`
(3985) and `renderDocument` (3989). The second takes no container and returns **unattached** nodes. So:

`parseAsync` → `renderDocument` → `cleanDocx(nodes)` → `makeDocxSafe` → append.

This is stricter than cleaning in `h`: the library sets `fill`, `stroke`, numbering classes, `src` and some styles **after**
`h` returns (3759, 3537, 3623, 3177), so `h` alone would miss them. `h` keeps only `withoutFrames`. The staging node goes: it
served `experimental` tab stops, which are off. An unattached `<style>` applies nothing, and unattached inline styles load
nothing. If `cleanDocx` throws, nothing was attached and the error label shows.

### 4.2 Style sheets: parse, pick, write new text

`new CSSStyleSheet().replaceSync(text)` parses. It is in all browsers since March 2023, takes no `@import` and belongs to no
page, so it applies and loads nothing **(prototype)**. A `<style>` in `createHTMLDocument()` was compared: its `@import` might
be requested (not measured), and it is no easier to test, because in jsdom its `sheet` stays `null` without a window
(`HTMLStyleElement-impl.js:54`). jsdom 26.1 has no `replaceSync` either; a test helper supplies it (section 8). Without
`replaceSync` the error label shows. The text of each `<style>` is thrown away and written again from what passed:

- **Rules:** plain style rules and `@font-face` (4.5). Everything else goes: `@import`, `@media`, `@layer`, `@property`,
  `@keyframes`, `@counter-style`, nested rules.
- **Selectors:** each one in the list must match a full pattern: compounds of an optional tag, classes and an optional
  `::before`, joined by a space or `>`, with at least one class of the library (`docx`, `docx-wrapper`, `docx_…`,
  `docx-num-…`). No `(`, `[`, `#`, `*`, `&` or `\`. A selector that fails is dropped, the others stay.
- **Scope:** each selector then gets `:where([data-docx-preview="<n>"])` and a space in front. Whatever follows, its subject
  is inside our box. `:where` adds no weight, so the app's own `.docx …` CSS wins or loses as before. `<n>` is a counter, new
  for each render, so **two previews** no longer share styles, theme colours or numbering.

### 4.3 Declarations: one function for rules and for inline styles

`cleanDeclarations(from: CSSStyleDeclaration)` reads **our** list of names from `from`, never the names in the file. For
inline styles it reads `element.style`, which the browser has already parsed (from a `cssStyle` object, VML text or a symbol
font), then empties the attribute and sets only what passed. `!important` is not copied; the library never writes it.

**Names** (all that 0.4.1 writes, from its source):

- Text: `color`, `font-family`, `font-size`, `font-style`, `font-weight`, `font-variant`, `text-align`, `text-indent`,
  `text-transform`, `text-decoration`, `text-underline-position`, `vertical-align`, `line-height`, `direction`,
  `writing-mode`, `white-space`, `overflow-wrap`, `hyphens`.
- Box: `width`, `height`, `min-height`, `margin`, `padding` and their four sides, `margin-inline-start`, `margin-inline-end`,
  `border` and its four sides, `border-collapse`, `border-spacing`, `table-layout`, `box-sizing`, `box-shadow`, `background`,
  `background-color`, `display`, `float`, `flex-flow`, `align-items`, `overflow`, `column-count`, `column-gap`, `column-rule`.
- Place: `position`, `left`, `top`, `z-index`, `transform`, `clip-path`. Lists: `content`, `list-style-position`,
  `list-style-type`, `counter-reset`, `counter-set`, `counter-increment`. SVG: `fill`.
- Added by us: `text-decoration-line`, `-style` and `-color`, because a shorthand reads as empty when one part has a `var()`;
  and `visibility`, only as `hidden`, which VML uses.

**Values:** the browser has split the text into declarations, so a value is one value. It must then match, **from start to
end**, a sequence of: a quoted string without a raw line break; a number, name, `#hex`, comma, `/`, `+`, `-`, `%`; or a
function from this list: `calc`, `var`, `counter`, `rgb`, `rgba`, `rotate`, `scale`, `rect`. So:

- an address needs `url(`, `src(`, `image(` or `image-set(`, and none of them passes, in any property; a `\` outside a string
  fails too, so `\75 rl(` never gets to mean anything;
- `var()` takes one name `--docx-…` and no fallback; the three counter properties take only `docx-num-…` names and numbers;
- `position` is only `static`, `relative` or `absolute` (floating VML boxes use the last).

The pattern is a second wall on one parsed value, not a filter over CSS text. A test gives it 1 MB: it must run in linear time.

### 4.4 Custom properties

Browsers keep these as raw text, so each has a full pattern of its own; any other `--name` is dropped.

- `--docx-<letters and digits>-color`: `#` and 3, 6 or 8 hex digits.
- `--docx-majorHAnsi-font`, `--docx-minorHAnsi-font`: one name of letters (any script), digits, spaces, `-` and `_`; written
  back quoted, with the alias of 4.5 in front.
- `--docx-<relationship id>` (picture bullet): exactly one `url(…)` with a base64 `data:` address, checked to the end.

### 4.5 Fonts

- From `@font-face` only `font-family`, `src`, `font-weight` and `font-style` are read; `src` must be one base64 `data:`
  address, as for bullets.
- Each embedded family gets the alias `docx-<n>-font-<i>`; only the alias is declared. So the app's fonts stay as they are.
- Every `font-family` list (rules, inline styles, symbols, theme) that names an embedded font gets the alias **in front of**
  the name: `"docx-7-font-1", Calibri`. Names are compared without quotes and case. The aliases are collected first, because
  the library puts the fonts after the styles that use them.
- A font that is not embedded keeps its name: installed fonts and the app's own go on working. The rule leaves with the
  preview's `<style>`; `FontFace` in `document.fonts` would need its own clean-up.

### 4.6 Elements, attributes, classes, ids

One walk over the tree. A tag that is not on the library's list is removed with its content. Attributes not named here go:

| Attribute | Kept when |
|---|---|
| `class` | each name, split at any white space, is `docx`, `docx-wrapper`, one of the 14 table marks (`first-row`, `no-hband` … from 2717 and 2774), or starts with `docx_` or `docx-num-`. A real style name has no tab, so its rules still match |
| `id` | becomes `docx-<n>-<id>` |
| `href` on `a` | `makeDocxSafe` as today; `#name` becomes `#` + `encodeURIComponent("docx-<n>-" + name)` |
| `src` on `img`, `href` on SVG `image` | starts with `data:` |
| `fill`, `stroke`, `stroke-width`, `x1` … `ry`, `width`, `height` | the value passes 4.3 |
| `style` | 4.3 |
| `lang`, `colspan`, `rowspan`, our placeholder mark | always |

### 4.7 The preview's own box

The scroll container (`stageRef`) gets an inline `contain: layout paint style` and `isolation: isolate`; inline, so a
`className` cannot undo it. It becomes the containing block for `absolute` and `fixed` boxes, clips at its edge, keeps
`z-index` inside and keeps counters apart ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/contain), in all browsers
since March 2022). It is the second wall for route 6 and the first for negative margins, transforms and huge sizes.

- Not on the inner box: that one has a fixed scaled size, and text that grows when a font arrives would be cut off.
- `fit` reads `clientWidth` and `offsetWidth`, which containment does not change; the box scrolls as before. Floating
  pictures are placed and clipped by their page (`section.docx`, 3290), inside this box **(prototype)**.

### 4.8 Embedded pages

They keep `sandbox=""` and the policy of #1359. Before that, their HTML is cleaned with a `DOMPurify(window)` **of our own**
(on the shared one an app's `setConfig()` undoes our options, measured), loaded on demand: `WHOLE_DOCUMENT`, and forbidden
besides the defaults `template`, `form`, `href`, `xlink:href`, `action`, `ping`. A hook first removes `<!--` and `-->` inside
`<style>`: Word writes them, and DOMPurify drops such a sheet whole. If `isSupported` is false it would return its input: the
page is then left out. Lost: links, pictures inside an SVG, the `text` colour of an old `<body>`, a few ids such as `title`.

Measured in Chromium: `preconnect` plain, in an inner `srcdoc` and in a shadow `<template>` connects under the policy alone and
not after cleaning; 198,074 random documents left no forbidden element.

## 5. Behaviour that changes for apps

Text for this PR's body; `CHANGELOG.md` is written in the release PR.

- **Security:** `DocxPreview`, `DocxRenderer`: the styles, fonts, class names and bookmark names of a Word file no longer
  affect the app's page, and showing a file asks nothing from an address in it. An embedded web page can no longer make the
  browser connect to an address.
- **Changed:** bookmarks have new ids, so an in-document link puts another `#…` in the address than before. Links in an embedded
  web page are plain text. A test that mocks `docx-preview` must mock `parseAsync` and `renderDocument`, not `renderAsync`.
- **Fixed:** two previews on one page no longer share styles; the two viewer fixes of section 7.

**As today:** web links open in the same tab; the markup, `.docx…` classes, props and CSP needs stay; the app's own CSS still
reaches the document.

## 6. Normal documents

Expected as today: fonts, bullets, tables, theme colours, right-to-left text, floating pictures, text boxes. **Lost on
purpose**, and without effect today either: `verticalAlign:` in a sheet (2384), `null` values, invalid colours such as
`#4f81bd [3204]`, unknown VML names (`mso-…`), `visibility: visible`, and rules of a style id that needs an escape.

## 7. Three small items in the same PR

1. **`role="status"` while a PDF loads.** `renderers/pdf.tsx:119` has it; only the test is missing, because the mock in
   `document-viewer-shell.test.tsx` never shows `loading`. Add a `mockPdfLoading` switch; expect the status with the default
   and with a passed label. No code change.
2. **Download name.** `source.internal.ts:240` can take the extension from the address: `fileData` with `/download.php` gives
   `Document.php`. Fix: in that fallback, not when it is a server page (`php`, `asp`, `aspx`, `ashx`, `jsp`, `do`, `cgi`).
   `/a.xlsx` and `/a.zip` keep theirs.
3. **Toolbar cut off** (`controllers.tsx:169`, `index.tsx:337`) over a tiny file in a viewer without a height. Fix: a
   zero-width strut, `before:block before:content-['']` with `before:h-31` in the picture's flex row and `before:h-53` in the
   PDF's. Not a `min-h` on the root: that would override an app's own small height.

## 8. Files, own code, tests

| File | Change |
|---|---|
| `src/custom/docx-styles.internal.ts` (new) | `cleanDocx` and its lists |
| `src/custom/docx-safety.internal.ts` | embedded pages through DOMPurify; the prefix in in-document links |
| `src/custom/docx-preview.tsx` | 4.1 and 4.7; the staging node goes |
| `document-viewer/source.internal.ts`, `renderers/{image,pdf}.tsx` | items 2 and 3 |
| `src/test/docx-preview-styles.test.tsx` (new), a shared `docx()` helper, the three files that mock `docx-preview` | tests |
| `docs/components/docx-preview.md` | "Files from other people": what is cleaned |

**Own code for approval (estimate): about 215 lines.** Name lists 45, declarations and values 35, sheets and selectors 40, custom
properties 15, fonts 25, the walk 40, embedded pages 15. The staging node saves about 10. No new export or dependency.

**Jest** (real `docx-preview`, tiny files). The helper for `replaceSync` parses in a `<style>` of an empty iframe, which has a
window in jsdom. jsdom does not check values, so only our patterns stand between a payload and the page: a stricter test of
them. Payloads must be balanced, or jsdom drops the sheet and the test passes for the wrong reason. **Each fails today:**

- 1, 2, 5: a colour, a numbering text and a size that add `body{display:none}`: the app's computed style stays. Every selector
  in every attached `<style>` starts with our scope. 3: a theme font with `url(` and one with `\75 rl(` are gone.
- 4, 7: an embedded font named like the app's: only the alias is declared; rules, inline styles, a symbol and the theme use it.
- 6: VML `position:fixed`, `!important`, `background:url(…)`: gone; `position:absolute` and sizes stay. 8: `fill="url(…)"`.
- 9: the tab trick leaves only `docx_x`. 10: a bookmark named like an app's id: `getElementById` finds the app's; the link
  points to the new id, also with a space, `%` and `ş`; two previews with the same file have different ids and scopes.
- 11: no `url(` in any `<style>`, `style`, `fill` or `stroke` except base64 `data:`. 13: `preconnect` plain, in `srcdoc`, in a
  `<template>`; a sheet in `<!-- -->` stays; an app's `setConfig()` changes nothing.
- The box has `contain` and `isolation`, also with a `className`. Items 1-3 (item 1 guards what is there).

**Guards, which pass on the first day:**

- **No loss (own CSS):** one normal file with styles, table styles, numbering, a picture bullet, theme, fonts, notes and VML.
  Rule by rule, what went in equals what came out, except the scope, the aliases and the list of section 6.
- **An update of `docx-preview`:** (a) the installed version is `0.4.1`; the message says to check 4.3 and 4.6 again; (b) the
  property names in the installed source (`style["…"]`, `cssStyle["…"]`, `output["…"]`, `style.x =`) are all on our list;
  (c) every tag, attribute, class form and selector of the normal file passes. In production, something new is only missing.
- Fail closed: no `replaceSync`, or a cleaner that throws: the error label, and nothing of the file in the page.

## 9. Verification

1. **Prototype first**, in Chromium, Firefox and WebKit. It must show that `replaceSync` with `@import` and `url()` requests
   nothing; that `contain` keeps `fixed`, a large `z-index`, negative margins and transforms inside, also while the box scrolls
   and with `fit` on and off; and that the normal file loses nothing: what `getPropertyValue` returns for each name of 4.3,
   above all shorthands with `var()`, `content` with counters, and `src` with and without quotes. If a shorthand reads as empty
   in one browser, add its parts to the list. If that is not enough, stop and report.
2. The checks of `AGENTS.md`, then an independent review of the plan and of the final head.
3. **Hostile files** in the three browsers, one per route and one with all: full addresses, a server that counts requests and
   connections, `preconnect` in a normal Chromium profile. **Control:** the same files with the cleaner off must send requests
   and change the page; without that, a clean result proves nothing.
4. The app before, during and after: the same screenshot outside the box, computed styles of `body`, text in the app's font.
5. Normal documents before and after, pixel by pixel; light and dark, a right-to-left app, 375 and 1280 px, a strict CSP;
   Escape in a dialog, in-document links, two previews. A person checks real Safari; not needed to merge.

## 10. Risks that stay

- **Our lists are the border, not the browser.** A mistake in them is a hole. Three things limit it: lists of what is allowed,
  a scope in front of every selector, and `contain` around the box. For requests there is no third wall: only 4.3 to 4.6.
  An app that needs one sets `img-src` and `font-src` in its CSP.
- Each update of `docx-preview` needs a person to look at the lists; until then new styling is missing, not dangerous.
- Jest uses another CSS parser than browsers do, so the browser runs of section 9 are part of the proof, not an extra.

## 11. Decisions

- **D1. Approach:** decided, B (top of this page).
- **D2. The own code of section 8:** approved with D1, which was put to the user as about 250 lines of our own code.
- **D3. HTML files in the viewer** (`renderers/text.internal.tsx:68`) use the same locked frame without the cleaning of 4.8, so by
  the same reasoning `preconnect` works there too (not measured on that path). Decided here: the same function there, in this
  PR, one line plus a test. Links in such files become plain text.
