# MasterDataGrid: a save keeps the rows the app reloaded

Status: approved after review: **option A**, with the review's points included. Base `16619f7c`, installed React 19.3.1.

Evidence: the reviewer reproduced the bug (jsdom, and Edge 5 of 5) and ran trials of this approach, the last one on 49 cases. This plan includes the changes those results asked for.

## 1. Goal and acceptance criteria

An app that saves and reloads its rows inside `onRowSave` keeps what the reload brought, also with `onDataChange={setRows}`.

1. A reload awaited in `onRowSave` and stored with `useState` stays on screen: new, removed and changed rows, and the server's value in an edited field.
2. Typed values never land on another record, also without `getRowId`. One exception there: a new row identical to the saved one, at its position, still gets the typed value. The grid cannot tell the two apart.
3. With `getRowId`, a saved value that 0.19.0 shows is still shown when **other** fields of the row change during the save.
4. No flicker to the old value; two rows saving at once keep both results.
5. No new prop or type.

## 2. Context

`saveEditingRow` (`src/custom/master-data-grid/hooks/use-editing.ts:108-156`) awaits `onRowSave`, takes the rows of the last commit (`dataRef`), writes the changes into the row with that id, and calls `onDataChange` with the whole array. Two faults:

- **Old rows.** After `setRows(fresh); return true` the grid goes on in a microtask, before React renders. It sends the old rows, and the last `setRows` wins.
- **Typed over server.** If the reload was rendered in time, the typed values still go over the server's. Without `getRowId` the id is a position, so after a shift they go into **another record**.

### Cases, with `onDataChange={setRows}` unless noted

| What the app does in `onRowSave` | On screen in 0.19.0 | After |
|---|---|---|
| Saves, no reload | Typed value | Same |
| Awaits a reload, not rendered yet | **Old rows + typed value** | Fresh rows |
| Awaits a reload, rendered | Fresh rows, **typed value over the server's** | Fresh rows |
| The same, no `getRowId`, the row moved | Typed value **in the wrong record** | Fresh rows |
| Moves the same row object, no `getRowId` | Typed value **in the wrong record** | Typed value in the moved row |
| Reuses the row object for another record, no `getRowId` | Typed value **in the wrong record** | Fresh rows |
| The reload removed the row or changed its id | Old rows, or fresh if rendered | Fresh rows; `onDataChange` not called |
| Starts a reload, does not await it | Typed value, then fresh rows | Same |
| Another field changes: busy flag, version, poll, array rebuilt on render | Typed value | Same with `getRowId`; see Risks without |
| The reload returns the edited field's old value | Typed value | Same |
| Saves a sub-row | `onDataChange` with an unchanged copy | Same, with the current rows |
| The grid unmounts, no reload (closed tab or dialog) | The parent gets the typed value | Same |
| `router.refresh()`, rows straight from props | The refresh comes later and wins | Same |
| No `onDataChange`, reload awaited | Fresh rows, no flicker | Same |
| No `onDataChange`, no awaited reload | Old value until the next data | Same |

**Not covered.** These still lose the reload, as in 0.19.0, because the grid has not received the fresh rows when it writes:

- rows set in `startTransition`, or shown through `useDeferredValue`;
- a cache that notifies React later (TanStack Query by default);
- a grid replaced by a skeleton during the reload;
- a sibling that suspends in the grid's `Suspense` boundary during the reload;
- a grid inside a hidden `<Activity>`.

**For these: leave out `onDataChange` if you reload in `onRowSave`.** It has no other use in the grid, and without it the grid never sends rows back.

## 3. Approach

All in `use-editing.ts`. When the save starts, note whether the row is one of the top-level rows (`dataRef.current.includes(row)`), and copy the row: that copy is "as loaded" below. After a successful `onRowSave`:

1. **Render what the app has set.** If there are changes and an `onDataChange`: `flushSync(bump)`, where `bump` is a counter update in the hook. The layout effect then puts the current rows in `dataRef`. The row is still locked and shows its typed values. If the flush brought no new `data`, `dataRef` goes back to what it held: another row's save may have just written there, and the app may render that later. `propRef`, set in the same effect, tells the two apart.
2. **Write only what is still as loaded.**
   - With `getRowId`: in the row with that id, each edited key whose value is still the loaded one (`Object.is`).
   - Without: in the same row object, wherever it is now, only if its **unedited** fields still equal the copy. An app that reuses row objects for other records would otherwise get the typed value in the wrong record. If that object is gone: in the row at its position, only if **all** its fields equal the copy.
   - In the same row object the edited keys are always written, with or without `getRowId`, as in 0.19.0: an app may have put the typed value into the object itself.
3. **Call `onDataChange`, or skip it.**
   - Something was written: call it with the new array.
   - A top-level row has nothing left to write: **skip**. A call would only repeat rows the app has, and it would put old ones over a reload that is still in a transition.
   - A sub-row: call it with a copy, as in 0.19.0.
   - After an unmount the last rows still hold the row, so it is written and called, as in 0.19.0.
4. **End editing in the same turn.** React commits both together, so the old value never shows.

The manual `dataRef` update stays. A save without `onRowSave` does not flush.

The layout effect does not depend on `[data]`. With an app whose `onDataChange` ignores the rows, `dataRef` would then keep them for good: saving "a" and then "b" in the same row would send "a" twice.

### Why `flushSync` is right here

- **It includes the app's earlier `setRows`.** The bump gets the sync lane, and React renders sync, continuous and default updates together: `lanes & 42` in 19.3.1, the same `SyncUpdateLanes` in 19.1.1, the lowest supported version. The bump is needed: with only a default update waiting, `flushSync` renders nothing.
- **It interrupts a transition render that is under way**, since the sync lane has a higher priority.
- **During a render or commit** it only logs an error and renders nothing, in both versions. This code cannot get there: it runs after an `await`, in a microtask.
- **The trial** gave no warnings, kept focus as in 0.19.0, and behaved the same on React 19.1.1.
- **Cost:** one synchronous render per save that has changes and an `onDataChange`. It also renders the app's other waiting updates early, except transitions.

The first version of this plan waited for a commit in a promise. That is larger, never ends after an unmount or in a hidden `Activity`, and hangs a test that awaits the save inside `act`.

### Without `getRowId`: which risk is worse

The full comparison has a price: a busy flag still set when the save ends, or a poll that changes another field, makes the row "different", and the saved value is missing until the next load. 0.19.0 shows it, so this is a regression.

Comparing only the edited keys is worse, even with a check that the number of rows is the same: in the trial that wrote into **another record**. That is wrong data that looks right, and the bug fixed here. A missing value is visible, already saved, and avoided by passing `getRowId`, which the docs recommend.

### Options

| | Option | Result | Size |
|---|---|---|---|
| **A** | **`flushSync`, then write the keys still as loaded, with docs (recommended)** | Fixes the documented wiring without app changes | about 30 lines |
| A2 | The same with a promise for the next commit | Same for state reloads; can hang | about 40 |
| A3 | Skip when the `data` array changed | Loses a value when two rows save, or when `data` is derived | about 20 |
| B | `onRowSave` returns "reloaded", or a flag | Exact, but only for apps that opt in; leaving out `onDataChange` already does it | about 5 |
| C | Pass an updater to `onDataChange` | Breaking for handlers that take an array; typed values still go over the server's | about 10 |
| D | Docs only | Apps wired as documented keep losing rows | 0 |

A second argument to `onDataChange` with the changes would not help: `setRows` ignores it.

## 4. OSS used

- **`flushSync`**, `node_modules/react-dom/cjs/react-dom.development.js:141-155`. In `react-dom-client.development.js`: lanes 1150-1152, `getNextLanes` 1210-1250, the render and commit check 18437-18441, the flush 20485-20528.
- **19.1.1**, from the source at tag `v19.1.1`: `ReactFiberLane.js`, `ReactFiberRootScheduler.js`, `ReactFiberWorkLoop.js`, `ReactDOMFlushSync.js`.
- **TanStack Query** (not a dependency): its default scheduler is `setTimeout(callback, 0)`, in `packages/query-core/src/notifyManager.ts`; the reviewer confirmed it in 5.108.9.

`react-dom` is already a peer dependency (`^19.1.1`). No new dependency.

## 5. Custom code (needs approval)

About 40 to 50 lines in `use-editing.ts`: the counter and flush (about 4), keeping another save's rows over the flush with `propRef` (5), the copy, the merge and the skip, replacing the current `map` (about 25), and `sameFields`, a shallow comparison for grids without `getRowId` (about 6). The library has no shallow-equal helper.

## 6. Files

| File | Change |
|---|---|
| `src/custom/master-data-grid/hooks/use-editing.ts` | Section 3 |
| `src/custom/master-data-grid/types.ts` | Comments on `onRowSave` and `onDataChange` |
| `docs/components/master-data-grid.md` | "Saving" and "Known limits" |
| `src/test/master-data-grid-save-timing.test.tsx` | Section 8 |

`CHANGELOG.md` is written in the release PR.

**Docs, "Saving"**, instead of "After a save the grid writes the changes into the rows through `onDataChange`":

> After a save the grid writes the changes into the current rows through `onDataChange`. If you or your reload replace the row with a new object during the save, an edited field whose value differs there keeps that value. If you change that field in the same row object in place, the typed value is still written. When nothing is left to write, `onDataChange` is not called. **If you reload the rows in `onRowSave`, await the reload and leave out `onDataChange`:** the cells keep the typed values until the fresh rows are there. With both, the grid can still put old rows over the reload when it has not received the fresh ones yet:
>
> - rows set in `startTransition` or shown through `useDeferredValue`;
> - a cache that notifies later, as TanStack Query does by default (`setTimeout(callback, 0)`);
> - a grid that a skeleton replaces during the reload;
> - a sibling that suspends in the grid's `Suspense` boundary during the reload;
> - a grid inside a hidden `<Activity>`.

**Docs, "Known limits":**

> Pass `getRowId` when rows can be edited. Without it, a saved value is not shown until the next load if another field of its row changed during the save, and unsaved changes stay at their position when a reload moves the rows.

**Type comments:**

- `onDataChange`: "Called after a row with changes is saved, with the current rows and the saved changes in them. Not called when, during the save, the row left the data or a new row object changed all its edited fields (without `getRowId`: any of its fields). After a sub-row's save it is always called, with the current rows but without the sub-row's changes: write those yourself. Leave it out when `onRowSave` reloads the rows."
- `onRowSave`, added: "To reload the rows here, await the reload and leave out `onDataChange`."

**Changelog**

Fixed:

> `MasterDataGrid`: rows that an app reloads and awaits inside `onRowSave`, and keeps in state, are no longer replaced by the old rows when `onDataChange` is set too. Typed values no longer go over the server's or, without `getRowId`, into another record. If you reload in `onRowSave`, leave out `onDataChange`: some reloads are not covered, such as rows set in a transition or a cache that notifies later (see the docs).

Changed:

> `MasterDataGrid`: after `onRowSave`, an edited field keeps your value instead of the typed one if you replaced the row with a new object during the save and the value differs there; an array or object rebuilt on every render counts as changed. Without `getRowId`, a change in any other field, for example a busy flag, keeps your whole row: pass `getRowId`. If you change an edited field in the same row object in place, the typed value is still written. When nothing is left to write, or the row left the data, `onDataChange` is not called (after a sub-row's save it still is); do work that must follow every save in `onRowSave`. A save with `onDataChange` now renders once synchronously, together with your other waiting updates.

## 7. Risks

- **No `getRowId` and another field changes during the save:** the saved value is missing until the next load (section 3).
- **The edited value is an array or object that the app rebuilds on render,** and the parent renders during the save: it counts as changed, so the saved value is missing until the next load.
- **The server resets an edited field to its old value,** also while it changes others: the typed value is written, as today. The grid cannot tell this from a field nobody touched.
- **An app that uses `onDataChange` as its "saved" signal** no longer gets it when nothing is left to write.
- **A skeleton that replaces the grid during a reload** still loses the reload, as today. The grid cannot tell it from a closed tab, where dropping the call would lose the value for apps that do not reload.
- **Two rows saving, with an `onDataChange` that updates the rows late** (in `startTransition`, or a cache that notifies later): both values are kept, unless the parent renders in between with a `data` array it rebuilds each time, while the rows are still on their way. The first saved value can then be missing until the next load. With any `data`, a render of the grid that is done before the second save ends does the same, as in 0.19.0.
- **An `onDataChange` that alters other rows:** a second row that is saving then counts as changed, so its saved value can be missing until the next load.
- **A slow page** feels the synchronous render at the end of a save.

## 8. Verification

New tests with `memoizeRows` on and off and in StrictMode. "Not rendered" resolves right after `setRows`, "rendered" after a commit.

**Fail today:**

1. `keeps the rows of a reload awaited in onRowSave` (a new, a removed and a changed row; not rendered; cell and row mode)
2. `shows the server's value in the saved row` (not rendered, and rendered)
3. `does not write into another record when a reload moves the rows without getRowId` (rendered)
4. `leaves the rows alone when the reload removed the saved row or changed its id` (not rendered, and rendered; `onDataChange` is not called)
5. `keeps a reload when two rows are saving`

Also fail today, added by the review, both without `getRowId`:

- `writes into the saved row's object where a reload moved it`
- `does not write into a row object the app reused for another record`

**Pass today, must keep passing:**

6. `gives the parent the saved value when the grid unmounted during the save` (no reload)
7. `shows the saved value when another field of the row changes during the save`, with `getRowId`, four cases: a busy flag, a version the app bumps, a poll, an array rebuilt on every render
8. `shows the saved value when the app copies its rows on every render`, without `getRowId`
9. `never draws the old value after a save without a reload` (a custom renderer records each value)
10. `calls onDataChange after a sub-row's save`
11. `ends the save inside act, also when the data never changes`
12. `keeps another row's unsaved changes through a reload`
13. The existing `keeps both rows when two saves finish together`

Added by the final review:

- `keeps both values when two saves end together and the app stores them in a transition`
- `calls onDataChange when the app put the typed value into the row object`, with and without `getRowId`
- `gives the parent both values when two saves end after an unmount`
- `sends the new value when an app that ignores onDataChange saves the row again`

**The late cache is not proven in jsdom**, whose task order is not a browser's: no test may claim it.

Then the checks in `AGENTS.md`, an independent review of this plan and of the final head, and a try in a real browser: an awaited reload in both edit modes, light and dark.

### Out of scope, and not covered

- **Save without a blur within 150 ms** loses the change: it is still in the cell's timer (`cell-renderer.tsx:176-203`).
- **Invalid text stays after Cancel:** it never leaves the cell (`cell-renderer.tsx:219-232`), so Cancel changes no value for the cell to follow.

## 9. Decisions

The custom code in section 5:

1. **Option A: approved.**
2. Not chosen: option D, docs only: no code, but apps wired as our docs show today keep losing rows until they change.
