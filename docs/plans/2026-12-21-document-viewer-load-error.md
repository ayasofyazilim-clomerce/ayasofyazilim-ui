# DocumentViewer: tell the app when a PDF cannot be shown

## 1. Goal

An app that makes a person read a PDF before they can go on (`onReachEnd`, `onReadProgress`) can tell when the PDF
cannot be shown at all.

Acceptance criteria:

- `DocumentViewer` takes an optional `onLoadError(document)`.
- It is called once for each `uri` while the viewer stays mounted, for a PDF that fails to load, whose source cannot
  be read, or that has a page that fails to draw.
- Zooming, searching, mounting the renderer again and re-rendering the app report nothing more; another `uri` starts
  again.
- PDFs only; without the prop nothing changes.
- `onReachEnd` and `onReadProgress` stay silent for that file, as before.

No issue: asked for by a consuming app. Its reading gate would stay locked for good on a damaged or protected PDF,
because neither existing event fires for one.

## 2. Context

- The PDF renderer already knows when a file failed (`failed` state): it uses it to hold back the end marker and the
  page observer. It only did so while an app was watching, and never said so.
- What was already reported lives above the renderer (`reported`, `furthest` in `DocumentViewer`), because
  `react-doc-viewer` mounts the renderer again whenever it re-renders. A failure is kept there too.

## 3. Approach

1. A third optional provider and hook (`LoadErrorProvider`, `useLoadError`) beside the two existing ones, in its own
   file, so an app can use any of them alone.
2. `DocumentViewer` keeps the set of `uri`s already reported and hands the renderer a function that reports a `uri`
   once, with the latest callback.
3. The PDF renderer calls it from its one failure handler (`onLoadError`, `onSourceError`, `onRenderError`).
4. Docs: the prop table, the exports and a section "When a PDF cannot be shown".

Where: this repository only. Custom code: none beyond the above.

## 4. Not in scope

- Showing an error message of its own, a retry, or anything for Word and picture renderers.
- A reason for the failure.

## 5. Risks

- The failure handlers were attached only while an event was watched; they now also attach when `onLoadError` is set.
  They only set the failed flag, which already blocked the end marker.

## 6. Verification

- Jest: load error, source error, a page that fails (once however many fail), a good PDF reports nothing, remount
  reports once, another document reports again, no callback, latest callback, the provider on its own.
- `pnpm lint`, type-check, build, the viewer suites.
