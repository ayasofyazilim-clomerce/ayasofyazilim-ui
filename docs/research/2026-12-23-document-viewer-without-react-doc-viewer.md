# Can `DocumentViewer` drop `react-doc-viewer`? (2026-12-23)

Main at `1dee88bb` (0.20.0). Nothing was installed or changed in the repository. Registry, GitHub and web facts were read
on 2026-12-23. "RDV" below is `react-doc-viewer` 0.1.16; its paths are inside `node_modules/react-doc-viewer/build`.

## Answer

**Yes. Recommendation: option (a), our own small shell.** RDV gives us four things: load the file, pick a renderer, show a
spinner, and small renderers for the lesser types. The PDF, image and Word renderers people use are already ours. Dropping
it removes 82 of the 108 packages in a test install, all the audit findings there (`tar`, critical), a second pdf.js in
the browser bundle, and the bug that loads a PDF again on every window resize.

(a) can keep every type shown today. Two types need a decision, because nobody else will cover them: `.msg` needs a
small library, and TIFF needs one outside Safari. Office files other than `.docx` can only be shown by Microsoft's online
viewer, as today; that should become opt-in.

**Runner-up: (b) with `@jdominguezg89/react-doc-viewer` 2.0.7.** It is technically sound and fixes most of RDV's faults.
But the package is eleven weeks old with one maintainer, has no `.msg`, and needs our PDF renderer moved to react-pdf 11
to avoid two pdf.js copies.

## Limits given for this work

- ui keeps a light, read-only viewer: PDF, images, plain text and simple `.docx`.
- Editing and faithful Office layout belong to a separate editor package. ui never depends on it.
- An app must be able to pass its own renderer for a type, including one that takes a `Blob` or `ArrayBuffer` and fills
  the height of its parent.
- Few dependencies, npmjs only, open source first; custom code needs approval.

## 1. What we use today

### Pieces of RDV

| Piece | Where | What it does for us |
|---|---|---|
| `DocViewer` | `src/custom/document-viewer/index.tsx:5` | the shell: state, file loading, renderer choice, spinner, "no renderer" text |
| `DocViewerRenderers` | `index.tsx:189` | nine built-in renderers, always in the list |
| `arrayBufferFileLoader` | `renderers/docx.tsx:3` | loads the file for `DocxRenderer` |
| types `DocRenderer`, `DocRendererProps` | `renderers/{docx,image,pdf}.tsx` | the renderer contract |
| header, page navigation, theme | switched off or unused (`index.tsx:76`) | nothing: we always pass one document and no `theme` |

How it works:

- **Choice** (`utils/useRendererSelector.js`): exact, case-sensitive match of `fileType` with each renderer's `fileTypes`;
  the highest `weight` wins, and the first in the list wins a tie. Without a `fileType` it sends a `HEAD` request and uses
  the content type (`utils/useDocumentLoader.js:32`).
- **Loading:** the file is fetched and read before the renderer is mounted. A renderer without a `fileLoader` gets the
  default one, a base64 data URL (`useDocumentLoader.js:73`).
- **Theme:** styled-components with fixed colours: `#eee` behind the document, `#fff` behind images, a `#444` spinner. It
  does not follow our tokens, so dark mode is wrong there. Its texts ("No Renderer for file type", "Download File",
  "Recipients", "Sender") are fixed English; our `labels` do not reach them.

### File types that reach consumers

| `fileType` | Shown by | How |
|---|---|---|
| `pdf`, `application/pdf` | ours | react-pdf 10: zoom, thumbnails, search, reading events |
| `image/jpeg`, `image/png`, `image/gif` | ours | `ImageCanvas` with zoom |
| `jpg`, `jpeg`, `png`, `image/jpg` | RDV | a plain `<img>`, no zoom: our renderer lists MIME types only |
| `bmp`, `image/bmp` | RDV | a plain `<img>` |
| `tif`, `tiff`, `image/tif`, `image/tiff` | RDV | its own decoder on a canvas; throws for CMYK, YCbCr, CIELab and transparency masks (`plugins/tiff/tiffToCanvas.js:571-583`) |
| `txt`, `text/plain` | RDV | text in a `<div>` without preserved line breaks |
| `htm`, `html`, `text/htm`, `text/html` | RDV | `<iframe sandbox="allow-same-origin">`, so no scripts; decoded with `atob`, which garbles non-ASCII UTF-8 text |
| `msg`, `application/vnd.ms-outlook` | RDV | `wl-msg-reader`: subject, sender, recipients, body; no attachments |
| `doc`, `docx`, `xls`, `xlsx`, `ppt`, `pptx` and their MIME types | RDV | Microsoft's online viewer in an iframe |
| `docx`, opt-in through `renderers={[DocxRenderer]}` | ours | local, with `docx-preview` |

**Not shown today:** `csv`, video, `webp`, `svg`, `odt`, and the extension `gif` (only `image/gif` works). They get "No
Renderer for file type ..." and a download link.

### Public surface

**Props of `DocumentViewer`:** `document: DocumentType` (required), `className`, `renderers: DocRenderer[]`,
`pdfWorkerSrc`, `labels: DocumentViewerLabels`, `onReachEnd(document)`, `onReadProgress(progress)`,
`onLoadError(document)`.

| Exported from `custom/document-viewer` | Ours | Re-exported from RDV |
|---|---|---|
| Types | `DocumentType`, `ReadProgress`, `DocumentViewerLabels`, `ReportReachEnd`, `ReportLoadError`, `ReportReadProgress` | `DocRenderer`, `DocRendererProps`, `DocViewerProps`, `FileLoaderComplete`, `FileLoaderFuncProps`, `FileLoaderFunction`, `IConfig`, `IDocument`, `IHeaderConfig`, `IHeaderOverride`, `IStyledProps`, `ITheme` |
| Values | `DocxRenderer`, `DEFAULT_DOCUMENT_VIEWER_LABELS`, `DocumentViewerLabelsProvider`, `useDocumentViewerLabels`, `applyPdfWorkerSrc`, `DEFAULT_PDF_WORKER_SRC`, `PdfWorkerSrcProvider`, `usePdfWorkerSrc`, `ReachEndProvider`, `useReachEnd`, `LoadErrorProvider`, `useLoadError`, `ReadProgressProvider`, `useReadProgress` | `DocViewerRenderers`; `BMP`, `HTML`, `ImageProxy`, `JPG`, `MSDoc`, `MSG`, `PDF`, `PNG`, `TIFF` and `TXT` `...Renderer`; `arrayBuffer`, `binaryString`, `dataURL`, `default` and `text` `...FileLoader` |

RDV's types are also in the props of the PDF and image renderers (`DocRendererProps`). There are nine more subpaths:
`controllers`, `load-error`, `pdf-worker`, `reach-end`, `read-progress`, `renderers` and `renderers/{docx,image,pdf}`.

**Docs that name the viewer:** `docs/components/document-viewer.md`, `docx-preview.md`, `annotated-document-viewer.md`,
`theme-configurator.md` and the README. `AnnotatedDocumentViewer` does not use RDV.

### Workarounds we carry

1. **The page is mounted again on every render of the shell.** RDV defines `Contents` inside its render function
   (`components/ProxyRenderer.js:21`), so React sees a new component each time. We memoise the whole element, the document,
   its array and the renderer list (`index.tsx:84`, `233-248`).
2. **A window resize cannot be worked around.** RDV re-renders itself on resize (`utils/useWindowSize.js`), so the PDF
   reloads at page 1 and zoom, search and thumbnails are lost. Our docs say so (`document-viewer.md:126`) and a test
   records it (`document-viewer-stable-documents.test.tsx:208`). **An app's own renderer loses its state the same way.**
3. **What was already reported lives in the parent** (`index.tsx:198-231`), because the renderer may start again. Keeping
   this is useful anyway: the promise is "once per `uri`".
4. **Tests** replace RDV or its PDF plugin with mocks, and `jest.config.ts:54` has to transform it.

### Faults found by reading the code (not run)

- **PDFs and images are downloaded twice:** once as a data URL by RDV's default loader, which nobody uses, and once by
  react-pdf or `ImageCanvas` from `uri`. The browser's cache may hide the second.
- **A network failure gives an endless spinner.** The loader catches the error and never completes
  (`utils/fileLoaders.js:82`), so our PDF renderer is not mounted and `onLoadError` does not fire. Our docs promise it for
  an "unreachable" file. An HTTP 404 does reach react-pdf.
- **`document.fileData` is not used as the source.** The loader fetches `uri` and overwrites it.
- **RDV's own `PDFRenderer`, which we re-export, should not work.** It runs react-pdf 9.0.0 with pdfjs-dist 4.3.136 and
  points it at the worker of 4.10.38 (`plugins/pdf/index.js:12`). pdf.js throws when the two versions differ
  (`pdfjs-dist@4.10.38/build/pdf.worker.mjs:56435`). Our own renderer has the higher weight, so nobody sees it by default.

## 2. Outside services and CDNs today

| What | Goes to | When | CSP | Avoidable today |
|---|---|---|---|---|
| Office files | `view.officeapps.live.com`, which gets the **document URL** and must be able to download it | by default for all six types | `frame-src` | only `.docx`, by passing `DocxRenderer` |
| PDF worker | `cdn.jsdelivr.net` (`pdf-worker.tsx:7`); no document data | by default for each PDF | `script-src` and `worker-src`, with `blob:` because pdf.js wraps a cross-origin worker | yes: `pdfWorkerSrc` |
| HTML and `.msg` bodies | whatever images and styles the document links to | when shown | the page's own policy applies | no |

A signed or private document URL is therefore handed to a third party when an app shows an Office file without
`DocxRenderer`. Such a viewer also cannot open `blob:`, local or login-protected files. Everything else stays in the
browser: RDV's own PDF worker is a bundled asset, not a CDN file.

## 3. Can an app pass its own renderer today?

**Yes**, through `renderers`. A renderer is a component with three static fields:

```tsx
const MyRenderer: DocRenderer = ({ mainState }) => {
  const data = mainState.currentDocument?.fileData;
  return data instanceof ArrayBuffer ? <MyViewer file={data} /> : null;
};
MyRenderer.fileTypes = ["docx"];
MyRenderer.weight = 1;
MyRenderer.fileLoader = arrayBufferFileLoader;
```

- An `ArrayBuffer` works. A `Blob` has to be made by the app: `fileData` is `string | ArrayBuffer`.
- **The weight is a trap.** For `pdf` a renderer needs `weight` 2 or more: ours has 1 and comes first in the list. For the
  other types 1 is enough.
- It can fill the height if the app gives the viewer one: the content box is a flex row that stretches its child. The
  child must set its own width.
- It is mounted again on every window resize.

### Smallest clean API per option

**(a)** One object, one input. `Blob` covers every need: `file.arrayBuffer()`, `file.text()`, `URL.createObjectURL(file)`.

```tsx
export type DocumentRendererProps = {
  document: DocumentType;
  /** The loaded file; undefined only with `load: false`. */
  file?: Blob;
};
export type DocumentRenderer = {
  /** Extensions and MIME types, compared without case. */
  fileTypes: string[];
  component: ComponentType<DocumentRendererProps>;
  /** false: do not download; the component uses `document.uri`. Default true. */
  load?: boolean;
};

<DocumentViewer document={doc} renderers={[{ fileTypes: ["docx"], component: MyDocx }]} />
```

- **The app's renderers win over ours**, the first match wins, and there is no weight.
- The component sits in a box that has the viewer's remaining height and full width, so `h-full` works. It stays mounted
  until `uri`, `fileType`, `fileData` or the component changes. The component must be defined outside render.
- An app wires any viewer in without ui knowing about it: `({ file }) => file ? <TheirViewer file={file} /> : null`.
- **No sudden break:** keep our own copy of the `DocRenderer` and `DocRendererProps` types and accept the old form for the
  deprecation window through a small adapter (a function is the old form, an object the new). Old renderers read
  `mainState.currentDocument`, and code typed against RDV may also read `documents` and `currentFileNo`, so the adapter
  fills these.

**(b)** The fork has the same contract as RDV (`fileTypes`, `weight`, `fileLoader`, `mainState`). Passing it on keeps
`renderers` as it is, but the fork's types become our public types and the weight trap stays. The object API above can also
be put in front of it with an adapter. Its content box gives a custom renderer full width and the height of its content; one
that fills the height must set `align-self: stretch` (the fork's `MIGRATION.md`).

**(c)** As today. A resize still mounts the app's renderer again.

## 4. Options

### Trees

Each was resolved in a temporary folder with `npm install --package-lock-only --ignore-scripts`, beside react 19.3.1 and
react-pdf 10.5.0, then checked with `npm audit`.

| Tree | Packages | pdf.js copies | `canvas` / `tar` | `npm audit` |
|---|---|---|---|---|
| react-pdf 10.5.0 alone, as in (a) | 26 | 5.4.296 | none / none | 0 |
| + RDV 0.1.16 (today) | 108 | 5.4.296, 4.10.38, 4.3.136 | 2.11.2 / 6.2.1 | 1 critical (`tar`), 1 high (`@mapbox/node-pre-gyp`) |
| + `@cyntler/react-doc-viewer` 1.17.1 | 93 | 5.4.296, 4.8.69 | 3.2.5 / none | 2 moderate |
| + `@iamjariwala/react-doc-viewer` 1.9.0 | 94 | 5.4.296, 4.8.69 | 3.2.5 / none | 0 |
| + `@jdominguezg89/react-doc-viewer` 2.0.7 | 43 | 5.4.296, 6.5.438 | none / none | 0 |

`canvas` and `tar` come by react-pdf 9.0.0 > pdfjs-dist 4.3.136 > `canvas ^2.11.2` > `@mapbox/node-pre-gyp` > `tar ^6`.
Our own lockfile does not show it: `pnpm.overrides` in `package.json` moves `canvas` to 3.1.2, for this repository only.

### Bundle size

esbuild, minified, everything reachable, React left out, in memory:

| Entry | min | gzip |
|---|---|---|
| react-pdf 10.5.0 | 423 kB | 126 kB |
| RDV | 433 kB | 130 kB |
| both, as `DocumentViewer` imports today | 854 kB | 254 kB |

RDV therefore about doubles the viewer: roughly **128 kB gzip more**, 305 kB of its minified size being pdf.js 4.3. Bundlers that follow
`new URL(..., import.meta.url)` also emit its 1.38 MB worker file, which is not downloaded unless its PDF renderer runs.

### (b) The forks

| | `@cyntler` 1.17.1 | `@iamjariwala` 1.9.0 | `@jdominguezg89` 2.0.7 |
|---|---|---|---|
| Last release | 2025-09-24 | 2026-09-14 | 2026-12-02 (first 2026-10-05) |
| Maintained | no: the README says work has stopped | yes, small | yes, one npm maintainer |
| GitHub stars | 483 | 22 | 2 |
| Licence | Apache-2.0 | Apache-2.0 | Apache-2.0 |
| React 19 | `>=17` | 17, 18, 19 | 19 only |
| react-pdf | `^9.0.0` | `^9.0.0` | 11.1.0 |
| Styling | styled-components | not checked | plain CSS with variables |
| Unpacked size | 3.7 MB | 8.7 MB | 1.9 MB, 1.27 MB of it the worker |
| PDF worker | unpkg CDN, fixed | not established | in the package |
| Office files | Microsoft | `.docx`, `.xlsx` local; the rest Microsoft | Microsoft, can be switched off |
| `.msg` | no | no | no |
| Verdict | **rejected**: abandoned, open advisory GHSA-fvhg-p4hf-79x3 | **rejected**: second pdf.js 4.x, `canvas` 3 | the only candidate |

The `@jdominguezg89` fork's shell is sound: its page component is defined at module level, it measures with a
`ResizeObserver` instead of mounting again, and it shows load errors. It adds `csv`, `gif`, `webp` and video. Its own code is
small (about 10 kB gzip, plus 4 kB for PDF). Against it:

- It is very young, and one person can stop. That is what happened to its parent, and it is why we are here.
- Two pdf.js copies until our renderer moves to react-pdf 11, which is React 19 only and turns Suspense and error boundaries
  on by default.
- Its look, ids and texts are its own: `theme` and locale files, not our tokens and `labels`.
- We would use its shell and its small renderers, but not its PDF viewer, its largest part.

### (c) Keep RDV and remove the old packages another way

| Way | Works for consumers? |
|---|---|
| `overrides` in our `package.json` | No. npm: "Overrides are only considered in the root `package.json` file for a project" |
| Ask each app to add overrides | Yes, but every app has to; react-pdf 10 under RDV is untested |
| Wait for upstream | No sign of it: 0.1.16 (2026-03-16) still pins react-pdf 9.0.0; its own `overrides` for `tar` do not reach us either |
| `bundleDependencies` | No: ships the same old packages inside our tarball |
| Import only parts of RDV | No: the bundle shrinks, the installed tree and the alerts stay |
| Build RDV into our `dist` without its PDF plugin, as a dev dependency | Yes, the tree is clean |
| Publish our own fork | Yes, but a second package to maintain |

The build-in way is the only workable one. The build makes one file per module without bundling (`tsup.config.ts`), so it
needs a special step, a replacement for the PDF plugin and hand-written types for what we re-export. `styled-components` and
`wl-msg-reader` stay, and so do the remounting, the fixed colours and the fixed texts. It costs about as much as (a) and
keeps the faults.

### Comparison

| | (a) own shell | (b) `@jdominguezg89` fork | (c) build RDV in |
|---|---|---|---|
| Packages that leave | RDV, react-pdf 9, pdfjs 4.3 and 4.10, canvas 2, tar 6, styled-components, `wl-msg-reader` unless kept | the same | RDV, react-pdf 9, both pdfjs 4, canvas 2, tar 6 |
| Packages that enter | none | the fork; react-pdf 11 and pdfjs 6.5 | none |
| Known alerts left in the tested tree | 0 | 0 | 0 expected, not resolved |
| pdf.js in the bundle | 1 | 2, or 1 after moving to react-pdf 11 | 1 |
| Our code (estimate) | 200-300 lines more: shell about 150, small renderers and the adapter about 100 | about 50-100 lines of adapter, plus the react-pdf 11 move | build step and types, about 100-150 |
| Reload on resize | gone | gone | stays |
| Colours and texts | our tokens and `labels` | the fork's | fixed |
| Our public types | our own | the fork's, or our own with an adapter | our own copy |
| Maintenance | ours, small | one outside person | frozen old code, ours |
| Licence | none new; Apache-2.0 notice if the TIFF decoder is copied | Apache-2.0 | Apache-2.0 notice in our package |

The viewer folder is 1,027 lines today. Some memo code in it goes away with (a).

### Does each type survive?

| Type shown today | (a) | (b) | (c) | Needs a library in (a)? |
|---|---|---|---|---|
| PDF, with zoom, search and events | keeps | keeps, our renderer | keeps | react-pdf, already there |
| JPEG, PNG, GIF | keeps; zoom also for extensions | keeps | keeps | no |
| BMP | keeps | keeps | keeps | no: MDN lists it in all main browsers |
| TIFF | **decision**: keep with a decoder, or download link | keeps, same decoder | keeps | yes: MDN says only Safari shows TIFF |
| plain text | keeps, with line breaks | keeps | keeps | no: `Blob.text()` and `<pre>` |
| HTML | keeps, safer | keeps, safer | keeps | no: `<iframe sandbox srcdoc>` |
| `.msg` | **decision**: keep with `wl-msg-reader`, or download link | **loses**, unless we write the same renderer | keeps | yes |
| `.docx`, simple and local | keeps | keeps, our renderer | keeps | `docx-preview` 0.4.1, already there |
| `.docx` through Microsoft | opt-in | keeps, can be off | keeps | no: an iframe, but an outside service |
| `.doc`, `.xls`, `.xlsx`, `.ppt`, `.pptx` | opt-in through Microsoft, else download link | keeps, can be off | keeps | no local viewer is proposed |
| CSV, video, WebP, SVG | not shown today; WebP and SVG are free with `<img>` | adds CSV, WebP, video | not shown | CSV as plain text: no; as a table: `papaparse`, already there |

**TIFF.** (1) Copy RDV's decoder: 23.5 kB of JavaScript, Apache-2.0, same limits as today, no dependency.
(2) `tiff` 7.1.3 (MIT, 2025-12-18, depends on `fflate` and `iobuffer`). (3) `utif2` 4.1.0 (MIT, last release 2023-05-06,
depends on `pako`). Which TIFF kinds (2) and (3) decode was not tested. In each case load it only when a TIFF is shown.

**`.msg`.** (1) `wl-msg-reader` 0.2.1, used today: no dependencies, no finding in the audit, 26 kB minified, but the last
release was 2023-01-20. (2) `@kenjiuno/msgreader` 1.29.0 (Apache-2.0, 2026-10-14, depends on `iconv-lite` and
`@kenjiuno/decompressrtf`), maintained but larger. (1) keeps today's behaviour at the lowest cost.

### What an app would lose with (a)

- The re-exported values (`DocViewerRenderers`, the ten `...Renderer` components, the five loaders) and the types that only
  describe RDV (`DocViewerProps`, `IConfig`, `IHeaderConfig`, `IHeaderOverride`, `IStyledProps`, `ITheme`). None of these
  affects `DocumentViewer`'s own props except `DocRenderer`. The loaders are about 20 lines to keep if wanted. The renderer
  components have to go at the same moment as the dependency: they cannot stay deprecated without it.
- Office files through Microsoft without asking, if that becomes opt-in.
- CSS aimed at RDV's ids (`#proxy-renderer`, `#react-doc-viewer`).

It is a breaking change under the repository's rules (removed exports): a minor release with a `CHANGELOG.md` entry. The
deprecation plan (`docs/plans/2026-12-22-deprecation-step.md`) recommends 30 days' notice, while the security alert speaks for
doing it sooner.

## 5. Recommended shape for (a)

1. **Shell:** find the type (`fileType`, else the extension of `fileName` or `uri`, else the `HEAD` content type), pick the
   renderer, use `fileData` or fetch once with an `AbortController`, and show loading, error and "cannot be shown" states with
   tokens and `labels`. A failed fetch calls `onLoadError` for a PDF.
2. **Built in:** PDF, images, text, HTML in a fully sandboxed iframe, and local `.docx` with the existing `DocxPreview`.
3. **PDF gets the loaded `Blob`**, so it is downloaded once. The price: react-pdf's range requests for large files are not
   used. `load: false` with the `uri` keeps them; choose in the plan.
4. **Exported, not default:** a renderer for Microsoft's viewer. Its docs say that the document URL leaves the app.
5. **`.msg` and TIFF:** as decided below, loaded only when needed.
6. Keep the contexts, `labels`, `pdfWorkerSrc`, and the three reading and error callbacks with their tests. The test at
   `document-viewer-stable-documents.test.tsx:208` flips: a resize must *not* load the PDF again.

## 6. Open questions for the owner

1. Is the custom code approved: about 200-300 lines instead of the fork?
2. Office through Microsoft: opt-in (recommended), still the default, or gone?
3. `.docx`: make the local preview the default (recommended)? Today the default is Microsoft's viewer.
4. `.msg` and TIFF: keep, or show a download link? Recommended: keep both, `.msg` with `wl-msg-reader` and TIFF with the
   copied decoder, unless no app needs them.
5. Removal at once in the next minor because of the alert (recommended), or after the notice period?

## 7. Not verified

- **No viewer was run.** Behaviour comes from source code and existing tests. The faults in section 1 need a test each.
- Which file types and which re-exports apps really use.
- That the fork works in Next.js 16 beside our renderer, and its worker with our build.
- `@iamjariwala`'s worker source and styling; TIFF coverage and bundle size of `tiff` and `utif2`; `@kenjiuno/msgreader` on
  real files.
- Option (c)'s build step was not tried. The line counts for our own code are estimates.
- The bundle numbers are esbuild's, not Next.js's. The trees are npm's; pnpm may place packages differently.
- Microsoft's terms and limits for the embed address: no current official page was found. That it needs a publicly reachable
  URL comes from the forks' READMEs.
- pnpm's documentation page for `overrides` could not be read; the rule is quoted from npm's documentation.
- Context7 was not available to this session; the packages' own files and official pages were used instead.

## Sources (all read 2026-12-23)

- This repository at `1dee88bb`: `src/custom/document-viewer/**`, `src/custom/docx-preview.tsx`, `src/test/document-viewer-*`,
  `package.json`, `pnpm-lock.yaml`, `tsup.config.ts`, `jest.config.ts`, `docs/components/*`
- Installed packages: `react-doc-viewer` 0.1.16, `react-pdf` 9.0.0 and 10.5.0, `pdfjs-dist` 4.3.136, 4.10.38 and 5.4.296,
  `wl-msg-reader` 0.2.1, `styled-components` 6.6.0, `docx-preview` 0.4.1
- Registry: <https://registry.npmjs.org/react-doc-viewer/0.1.16>, <https://registry.npmjs.org/react-pdf/9.0.0>,
  <https://registry.npmjs.org/pdfjs-dist/4.3.136>, <https://registry.npmjs.org/canvas/2.11.2>,
  <https://registry.npmjs.org/@mapbox%2Fnode-pre-gyp/1.0.11>, <https://registry.npmjs.org/@cyntler%2Freact-doc-viewer>,
  <https://registry.npmjs.org/@iamjariwala%2Freact-doc-viewer>, <https://registry.npmjs.org/@jdominguezg89%2Freact-doc-viewer>,
  <https://registry.npmjs.org/wl-msg-reader>, <https://registry.npmjs.org/@kenjiuno%2Fmsgreader>,
  <https://registry.npmjs.org/tiff>, <https://registry.npmjs.org/utif2>
- The published tarballs of the three forks (`README.md`, `MIGRATION.md`, `CHANGELOG.md`, `dist`)
- Repositories: <https://github.com/Alcumus/react-doc-viewer>, <https://github.com/cyntler/react-doc-viewer>,
  <https://github.com/mehuljariwala/react-doc-viewer>, <https://github.com/jdominguezg89/react-doc-viewer>
- react-pdf 11.0.0: <https://github.com/wojtekmaj/react-pdf/releases/tag/v11.0.0>
- npm `overrides`: <https://docs.npmjs.com/cli/v11/configuring-npm/package-json#overrides>
- Image formats: <https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Formats/Image_types>
- `iframe`, `sandbox`, `srcdoc`: <https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe>
- Advisory: <https://github.com/advisories/GHSA-fvhg-p4hf-79x3>; the `tar` advisories come from `npm audit`, for example
  <https://github.com/advisories/GHSA-23hp-3jrh-7fpw> (critical)
