# Feedback rules and screens

**Status:** an independent review passed it on 2026-12-24; its last three points are in the text. The decisions in section 12 are taken.

## 1. Goal and acceptance criteria

An app that was not built from the source app can add the Feedback screens (the list and the item) from this library, with thin wiring of its own. The source app then deletes its copies and imports ours.

Done when, over two releases:

1. The rules and screens take data, texts, capabilities and callbacks as props. They know no route, sign-in, service call, permission name or generated type.
2. Every text has an English default and a label prop.
3. The rules run in a server component: no `"use client"`, no DOM, no client module loaded at run time.
4. The list is a `MasterDataGrid` with presets. No second table.
5. `docs/components/feedback-wiring.md` lists everything an app must provide, and a type-checked example with made-up data runs in the tests.
6. Keyboard, screen reader, right-to-left, 375 px, light and dark work (section 9).
7. Each release needs one pull request in the source app.
8. No new dependency and no changed peer range.

**Release A:** the access rules, what the list needs, and the list with its sender chip. **Release B:** the item screen with its rules, and the reply box.

**Not in scope:** the launcher's wiring, uploads, and the page side of "Show on page" (decision 5).

## 2. Context

`L:` is this worktree, `S:` the read-only copy of the source app (file names only, the app is private).

| Fact | Where |
|---|---|
| The thread, notes view and notes reader are already ours; the source only feeds them | `L: src/custom/feedback-thread.tsx:91`, `feedback-notes-view.tsx`, `lib/page-notes-text.ts:389` |
| Views, query, item actions, gate and thread builder are pure already. Access and gate look permissions up by name; the item rules import generated types | `S: feedback-access.ts:39,90-214`, `gate.ts:48`, `feedback-item.ts:6-15` |
| The source table is the grid with a generated schema, renderers and filters | `S: feedback-table.tsx:133-250` |
| Its URL keys have no prefix (`status`, `module`, `skipCount` …), beside `view`. A filter change keeps the other keys | `S: feedback-list-query.ts:94-124`; `L: master-data-grid/utils/server-filter-url.ts:20` |
| A grid's `t` replaces the provider's resources. Each missing key falls back to English by itself, except `pagination.totalItems`: without it the count has no label, on purpose | `L: master-data-grid.tsx:200`, `default-resources.ts:17-21`, `row-count-summary.tsx:58-60` |
| When the focused node leaves an open dialog, Radix puts focus on the dialog's container (from a `MutationObserver`, so after layout effects and before effects) | `@radix-ui/react-focus-scope` `dist/index.mjs`, `handleMutations` |
| `emptyComponent` hides the filters; `t["table.noResults"]` does not | `L: docs/components/master-data-grid.md:332-336` |
| An export of a `"use client"` module is a client reference on the server, so calling it there throws | `L: src/test/format-date-server-safe.test.ts:8-13` |
| A dialog opened from state returns focus to its opener, or to the menu's button. If the opener is gone, focus stays on the body | `L: docs/components/dialog-focus.md:19-25` |
| `SheetContent` is `w-3/4` below `sm`: about 281 px on a 375 px phone. The source's drawer does not override it | `L: src/components/sheet.tsx:77`; `S: item-sheet.tsx:30-36` |
| In the source, a **rejected** reply, status or issue-link request never clears the busy state, and a rejected file read stays on "Reading". Deletes already handle it | `S: reply-box.tsx:35-40`, `status-select.tsx:55-60`, `issue-link-dialog.tsx:55-60`, `item-files.tsx:207-211`, `no-answer.ts:6` |

The repository has no `docs/adr/`, no `examples/` folder (it is only proposed in `2026-12-22-visual-docs.md`) and no research note for this work.

**Assumptions.** One is confirmed: the source's own `DataGrid` wrapper only adds export defaults, and export is off here, so `FeedbackList` replaces it.

- Ids are GUIDs in lower case, as the source's service writes them (`S: feedback-list-query.ts:14-16,42`). The wiring doc says so.
- The path check behind "sent from" lives in a package outside the copy. It stays in the app, which passes a finished `sentFromHref`.

## 3. Inventory

A and B name the release. A helper that only the item screen uses moves in B, and the source keeps its own until then.

### Rules and helpers

| Source file | Result | New place |
|---|---|---|
| `feedback-access.ts` | **moves (A)**, on capabilities, with the item actions: the whole file changes its input at once. The permission names and the function from permissions to capabilities **stay** | `lib/feedback-access` |
| `gate.ts` | **moves (A)**; the two permission names stay | `lib/feedback-access` |
| `feedback-list-query.ts` | **moves (A)**; the route becomes `basePath` | `lib/feedback-list-query` |
| `feedback-item.ts`: id check | **moves (A)** | `lib/feedback-list-query`, which never loads the notes reader: the source's layout uses the check on every page |
| `feedback-item.ts`: thread builder with the status tones, issue link | **moves (B)** | `lib/feedback-item` |
| `feedback-item.ts`: `fillText` | **replaced (B)** | `lib/fill-template` |
| `feedback-item.ts`: image path, sent-from link, redirect target, cross-site check, interception marker | **stays**: routes and route handlers | |
| `feedback-attachment.ts`: kind, is-text, safe name | **moves (B)** | `lib/feedback-item` |
| `feedback-attachment.ts`: `formatFileSize` | **replaced (B)** by a new `locale` option | `formatBytes` in `lib/utils` |
| `feedback-notes.ts`: read notes, message text, pictures | **moves (B)**; the image address comes from a function | `lib/feedback-item` |
| `feedback-notes.ts`: labels | **stays** until B, then becomes part of the app's label mapping | |
| `feedback-note-page.ts` | **moves (B)**, not exported | inside `custom/feedback-item-notes` |
| `modules.ts`: `feedbackModuleLabel` | **moves (A)** | `lib/feedback-item` |
| `modules.ts`: `feedbackModuleOptions`; `menu-modules.ts`; `feedback-attachment.ts`: file path | **stays**: the app's menu, permissions and route | |

### Screens

| Source file | Result | New place |
|---|---|---|
| `feedback-table.tsx` | **replaced (A)** by grid presets | `custom/feedback-list` |
| `view-switch.tsx` | **moves (A)** (decision 1) | `custom/feedback-list` |
| `list-page.tsx` | its layout **moves (A)**; loading, guards and errors **stay** | `custom/feedback-list` |
| `item-view.tsx` | **moves (B)** | `custom/feedback-item-view` |
| `item-files.tsx`, `item-notes.tsx` | **move (B)** | `custom/feedback-item-files`, `custom/feedback-item-notes` |
| `item-notes.tsx`: copy button | **replaced (B)** | `hooks/use-copy-to-clipboard` |
| `sender-chip.tsx` | **moves (A)** | `custom/feedback-sender-chip` |
| `status-select.tsx`, `issue-link-dialog.tsx`, `reply-box.tsx` | **move (B)** | `custom/feedback-status-select`, `-issue-link-dialog`, `-reply-box` |
| `item-sheet.tsx` | **moves (B)**; `router.back()` becomes `onClose` | `custom/feedback-item-sheet` |
| `confirm-alert.tsx` | dialog **replaced (B)** (decision 3); focus after a removal **moves**, rewritten | `useConfirm`; an internal hook |
| `no-answer.ts` | **moves (B)**, not exported | an internal helper |
| `content-region.ts`, `layout.tsx` | **stays**: the app owns the region, B takes its id | |
| `item-screen.tsx`, `load-item.ts`; `page.tsx`, `[id]/page.tsx`, `@modal/*`, `loading.tsx` | **stays**: loading, guards, breadcrumb, pages | |

### The rest stays in the app

| Source files | Why |
|---|---|
| `api/feedback/**`, `routes/*`, `link-response.ts`, `feedback-upload.ts`, `feedback-upload-client.ts` | route handlers, link response, upload checks |
| `availability.ts`, `module.ts`, `server.tsx`, `mount.tsx`, `lazy.tsx`, `project-feedback-routes.ts`, `feedback-routes.ts` | module registration, gate call, where the button shows |
| `feedback-client.tsx`, `feedback-page.ts`, `labels.ts`, `feedback-notes-file.ts`, `feedback-notes-file-name.ts` | the launcher's wiring |
| `feedback-show-on-page.ts`, `feedback-show-on-page-run.ts`, `show-on-page-client.tsx`, `replay-texts.ts` | decision 5 |
| one more dialog with its helpers and texts | specific to the source app; the list has a slot for its button |
| `Feedback/`, `FeedbackList/`, `FeedbackItem/` texts | translations stay; the English defaults are written from their `en.json` |

## 4. Exported API, release A

Names under `@ayasofyazilim-clomerce/ui`. Field names of items and of the query stay those of the source's service, so its answers pass without mapping.

```ts
// lib/feedback-access  (pure)
export type FeedbackScope = "own" | "organisation" | "all";
export type FeedbackView = "mine" | "shared" | "organisation" | "all";

/**
 * What the app's permissions allow. A missing value is "no". `canSeeOwn`, `canSeeOrganisation`, `canSeeAll` and
 * `canSend` must each include the app's base permission for the module: the rules cannot check it.
 */
export type FeedbackCapabilities = Partial<Record<
  | "canSeeOwn" | "canSeeOrganisation" | "canSeeAll" | "canList" | "canOpen" | "canSend"
  | "canReply" | "canReplyOwn" // to any item they manage; to an item they sent
  | "canSetStatus" | "canSetIssueLink" | "canDelete" | "canDeleteImages" | "canDeleteFiles"
  | "canViewImages" | "canDownloadFiles" | "canReadFiles", boolean>>;
export interface FeedbackAccess {
  scope: FeedbackScope | null; canManage: boolean;
  canList: boolean; views: FeedbackView[]; defaultView: FeedbackView | null;
  canFilterByOrganisation: boolean; canOpenItem: boolean;
}
export type FeedbackItemActions = Record<
  | "setStatus" | "reply" | "setIssueLink" | "deleteItem" | "deleteImage" | "viewImages"
  | "downloadFile" | "readFile" | "deleteFile" | "isAuthor", boolean>;
export function feedbackScope(can: FeedbackCapabilities): FeedbackScope | null;
export function feedbackAccess(can: FeedbackCapabilities): FeedbackAccess;
export function canOpenFeedbackItem(can: FeedbackCapabilities): boolean;
export function feedbackUserRef(id: string | null | undefined): string | null;
export function isFeedbackAuthor(userId: string | null | undefined, creatorRef: string | null | undefined): boolean;
export function feedbackItemActions(can: FeedbackCapabilities, isAuthor: boolean): FeedbackItemActions;
export function isFeedbackAvailable(input: { enabled: boolean; canSend: boolean; getAvailability: () => Promise<boolean> }): Promise<boolean>;

// lib/feedback-list-query  (pure)
export type FeedbackStatus = "New" | "UnderReview" | "Planned" | "Done" | "Declined";
export type FeedbackVisibility = "Public" | "Private";
export const FEEDBACK_STATUSES: readonly FeedbackStatus[], FEEDBACK_VISIBILITIES: readonly FeedbackVisibility[];
export const FEEDBACK_MAX_PAGE_SIZE = 100, FEEDBACK_DEFAULT_PAGE_SIZE = 10;
export interface FeedbackListQuery {
  module?: string; status?: FeedbackStatus; visibility?: FeedbackVisibility;
  filterCreatorUserId?: string; filterTenantId?: string;
  skipCount: number; maxResultCount: number;
}
export function feedbackListQuery(input: {
  params: Readonly<Record<string, string | string[] | undefined>>; access: FeedbackAccess; userId: string | null | undefined;
}): { view: FeedbackView | null; query: FeedbackListQuery; senderFilter: string | null };
export function isFeedbackId(value: string): boolean;
export function feedbackListHref(input: { basePath: string; view?: FeedbackView; keep?: Readonly<Record<string, string | undefined>> }): string;

// lib/feedback-labels  (pure)
export interface FeedbackListLabels {
  you: string; statuses: Record<FeedbackStatus, string>; visibilities: Record<FeedbackVisibility, string>;
  viewsLabel: string; views: Record<FeedbackView, string>; hints: Record<FeedbackView, string>;
  columns: Record<"status" | "message" | "sender" | "organisation" | "module" | "visibility" | "images" | "sent", string>;
  filters: Record<"status" | "module" | "visibility" | "organisation" | "any", string>;
  filterBySender: string; sentBy: string; sentByUnknown: string; clearSender: string;  // the last three: the chip
  empty: string; emptyMine: string; noResults: string;
}
export type FeedbackLabelsInput<T>;  // every level optional; `undefined` keeps the English default
export const DEFAULT_FEEDBACK_LIST_LABELS: FeedbackListLabels;

// lib/feedback-item  (pure)
export interface FeedbackListItem {
  id?: string; title?: string | null; text?: string | null;
  status?: string; visibility?: string; module?: string | null;
  creatorUserRef?: string | null; creatorDisplayName?: string | null;
  tenantName?: string | null; imageCount?: number; creationTime?: string;
}
export function feedbackStatusLook(status: string | undefined): { badge: BadgeVariant };   // B adds `tone`, for the thread
export function feedbackModuleLabel(options: readonly FeedbackOption[], value: string): string;
export interface FeedbackOption { value: string; label: string }

// custom/feedback-list  ("use client")
export interface FeedbackListProps {
  items: FeedbackListItem[]; totalCount: number;
  access: FeedbackAccess; view: FeedbackView; query: FeedbackListQuery;
  basePath: string;                    // "/en/feedback"; an item opens at `${basePath}/${id}`
  currentUserRef?: string | null; localization: Localization;
  moduleOptions?: FeedbackOption[]; organisationOptions?: FeedbackOption[];
  labels?: FeedbackLabelsInput<FeedbackListLabels>; gridResources?: Partial<MasterDataGridResources>;
  actions?: React.ReactNode;           // beside the views
  notice?: React.ReactNode;            // between the hint and the table
}
export function FeedbackList(props: FeedbackListProps): React.ReactElement;
export function FeedbackViewSwitch(props: Pick<FeedbackListProps, "access" | "view" | "basePath" | "labels">): React.ReactElement;
/** The presets alone, for an app with its own wrapper around the grid. Client code only. Key that grid by `view`. */
export function feedbackListGridConfig(options: Omit<FeedbackListProps, "items" | "actions" | "notice">): MasterDataGridConfig<FeedbackListItem>;

// custom/feedback-sender-chip  (server-safe)
export function FeedbackSenderChip(props: { text: string; clearLabel: string; clearHref: string }): React.ReactElement;
```

**`FeedbackList` has no function props**, so a server page can render it directly. An address is built from the `basePath` string for the same reason.

**The source's side of A** is one pull request:

- **New:** the function from permissions to capabilities, with the root-permission tests, and the list's label mapping.
- **List page:** `<FeedbackList>` with `gridResources` (it has no grid provider) and its extra button in `actions`. Its table, view switch and sender chip go.
- **Access and gate callers:** `load-item.ts`, `mount.tsx`, `server.tsx`, `feedback-show-on-page.ts` and the extra dialog's gate pass capabilities; `mount.tsx` turns the service's answer into a boolean and passes `basePath` to `feedbackListHref`.
- **The item screen stays until B with its own helpers and texts,** so it needs no label mapping. It only follows the renamed fields: `isAuthor` in `item-view.tsx`, the three file actions in `item-files.tsx`, and `load-item.ts` (actions, scope, `basePath`); the first two also take the `FeedbackItemActions` type from us. Its tests follow, `feedback-list-texts.test.ts` too, and the allow-list in `feedback-layout-imports.test.ts` gets our modules.
- **Imports only:** `feedback-item.ts` (user reference), `status-select.tsx` (status list), the two link routes and `feedback-show-on-page.ts` (id check), `load-item.ts` (module label).

## 5. Exported API, release B

Final names are confirmed when B starts; the shape is fixed here so that A does not block it.

```ts
// lib/feedback-labels, added  (pure). FeedbackItemLabels extends this with the item screen's own texts
export interface FeedbackThreadLabels extends Pick<FeedbackListLabels, "you" | "statuses"> {
  unknownUser: string; statusChanged: string;   // "changed the status from {0} to {1}"
}

// lib/feedback-item, added  (pure)
export interface FeedbackImage { id?: string; fileName?: string | null; mimeType?: string | null }
export interface FeedbackFile extends FeedbackImage { sizeBytes?: number; creationTime?: string }
export interface FeedbackReply { id?: string; time?: string; text?: string | null; authorUserRef?: string | null; authorDisplayName?: string | null }
export interface FeedbackStatusChange { id?: string; time?: string; fromStatus?: string; toStatus?: string; userRef?: string | null; displayName?: string | null }
export interface FeedbackItemDetail extends FeedbackListItem {
  url?: string | null; page?: string | null; issueLink?: string | null;
  replies?: FeedbackReply[] | null; statusChanges?: FeedbackStatusChange[] | null;
  images?: FeedbackImage[] | null; attachments?: FeedbackFile[] | null;
}
export function buildFeedbackThread(input: {
  item: FeedbackItemDetail; currentUserRef: string | null; formatTime: (iso: string) => string;
  images?: FeedbackThreadImage[]; labels?: FeedbackLabelsInput<FeedbackThreadLabels>;
}): { message: FeedbackThreadMessage; entries: FeedbackThreadEntry[] };
export function parseFeedbackIssueLink(input: string): { ok: true; value: string | null } | { ok: false };
export function isSafeIssueLink(link: string | null | undefined): boolean;
export function feedbackFileKind(mimeType: string | null | undefined): "markdown" | "json" | "text" | "log" | "csv" | "pdf" | "other";
export function isFeedbackTextFile(mimeType: string | null | undefined): boolean;
export function feedbackFileName(file: FeedbackFile): string | null;
export function readFeedbackNotes(text: string | null | undefined): ParsedPageNotes | null;
export function feedbackMessageText(text: string | null | undefined, notes: ParsedPageNotes | null): string;
export function feedbackNotesPictures(input: {
  images: readonly FeedbackImage[] | null | undefined; canView: boolean; imageHref: (id: string) => string;
}): FeedbackNotesViewPicture[];        // empty without `canView`

// custom/feedback-item-view  ("use client")
/**
 * Every failure resets the control and keeps the input and the focus. A toast shows only with a `message`:
 * without one the app has shown the error itself. A callback may also reject: the toast is then `labels.noAnswer`.
 */
export type FeedbackActionResult = { ok: true } | { ok: false; message?: string };
/** Shown in the file's own region, never as a toast. */
export type FeedbackReadResult = { ok: true; text: string; truncated?: boolean } | { ok: false; message?: string; noText?: boolean };
export interface FeedbackItemViewProps {
  item: FeedbackItemDetail; actions: FeedbackItemActions; currentUserRef?: string | null;
  notes?: ParsedPageNotes | null; moduleLabel?: string | null; showOrganisation?: boolean;
  sentFromHref?: string | null;        // already checked by the app
  variant?: "page" | "drawer";
  locale: string; formatTime: (iso: string) => string;
  imageHref: (imageId: string) => string; fileHref: (fileId: string) => string;
  // Result = Promise<FeedbackActionResult>
  onReply?: (text: string) => Result; onSetStatus?: (status: FeedbackStatus) => Result;
  onSetIssueLink?: (link: string | null) => Result;
  onRemoveImage?: (imageId: string) => Result; onRemoveFile?: (fileId: string) => Result;
  onReadFile?: (fileId: string) => Promise<FeedbackReadResult>;
  onDelete?: () => Result; onDeleted?: () => void;   // onDeleted: go to the list and reload it
  focusAfterDeleteId?: string;         // an element that outlives the item
  showOnPage?: { path: string; onShow: (note: ParsedPageNote) => void } | null;
  labels?: FeedbackLabelsInput<FeedbackItemLabels>;
}
```

- **The app needs a small client component around `FeedbackItemView`:** its props are functions, which a server page cannot pass. The page loads the item and gives plain data to that component, which holds the callbacks, `formatTime` and the addresses. The wiring doc and the example show it.
- An action shows only when `actions` allows it **and** its callback is given. Removing a picture needs `deleteImage` **and** `viewImages`: without the second there is no picture to choose. The service must still check every call.
- **A failed file read** is told inline: `noText` shows `labels.files.noText`, else `message` is shown, and a rejected call shows `labels.noAnswer`. `{ ok: false }` alone closes the region and returns to idle. After each, the file can be read again.
- `FeedbackItemFiles`, `FeedbackItemNotes`, `FeedbackStatusSelect`, `FeedbackIssueLinkDialog` and `FeedbackReplyBox` are exported with the matching part of these props. `FeedbackItemSheet` takes `title`, `wide`, `onClose`, `closeLabel` and `children`.
- After a successful call the app reloads its data inside the callback (or in `onDeleted`). After a successful **delete**, every action of the item stays locked until it unmounts, because the dialog is closed and the old item is still on screen.

**File sizes.** `formatBytes` gains `locale?: string`: `Intl.NumberFormat` writes the number with at most `decimals` decimals, and an invalid locale gives English. Without `locale` nothing changes, also for odd input. The files section calls it with `decimals: 1` and `units: labels.files.sizeUnits` (default `["B", "KB", "MB"]`), which gives the source's result: whole bytes have no decimals, and MB is the last unit. A size that is negative or not finite is left out by the files section, not by `formatBytes`.

**The source's side of B** is one pull request: the client component, the item's label mapping, and new imports. Its item screen, with the helpers that section 3 marks B, goes.

**What B waits for.** The source will change its reply box, status select, issue link and file read to handle a rejected request. B ports that version and its tests, so B starts after that change is merged. If the two differ, this contract holds: the busy state ends, the typed text or address stays, the status goes back, the file can be read again, and `labels.noAnswer` is shown (a toast; inline for a file read). A does not depend on it.

## 6. What changes compared to the source, and why

| Release | Change | Why |
|---|---|---|
| A | Rules take capabilities, and the gate a `() => Promise<boolean>`. `"tenant"` is `"organisation"`, `isAdminScope` is `canManage`, `isOwn` is `isAuthor`; the file actions are `downloadFile`, `readFile` and `deleteFile` | agreed terms; plain names |
| A, B | A value put into a text is not read again for `{1}` or `$&` (A: the list's texts; B: the item's) | `fillTemplate` replaces once |
| A | In "Shared", a sender link no longer adds `visibility=Public` to the address | the view already sets it |
| A, B | An unknown status shows its raw name in a gray badge (A: the list; B: the item) | today it falls to the default (primary) badge; a newer service must not look like a call to action |
| A | View switch and chip use logical spacing; names, titles and messages get `dir="auto"` | right-to-left |
| B | Confirming closes the dialog, then the request runs. The source kept it open with disabled buttons | `useConfirm` (decision 3); a second click is ignored while the request runs |
| B | The reply box and status select are not `disabled` while saving. They ignore input and are marked busy | disabling the focused control loses the keyboard position |
| B | After a removal, focus moves when the row is really gone, and only if focus was lost | the source moved it while the dialog closed |
| B | The drawer is full width below `sm` | 281 px is too narrow for the item |
| B | The notes column's height reads `--feedback-top` (default `4rem`) | the source hard-codes its shell's bar |

Unchanged on purpose: views and defaults, the URL keys, the page limit of 100, "Mine" with no user id showing nothing, and file text shown as plain text only.

## 7. Approach

**Focus (B).** Reused from the library, so the source's code for these goes: Cancel, Escape and a failed request on delete (menu button), and on image or file removal (its button); the issue-link dialog has a trigger.

`dialog-focus.md` does **not** cover two cases, because the opener is gone:

- **An image or file was removed.** An internal hook in the item view (the section itself goes with its last file) remembers its position. Once the id has left the props **and** the confirm dialog has closed (a fast reload can come before the end of its exit animation), a **layout effect** checks whether focus is lost: on the body, **or on the enclosing dialog's container**, where Radix puts it in a drawer. If so, it focuses the next remove button, else the one before, else the item's title. Focus anywhere else is left alone. **To be probed** in the drawer too, also with an instant answer.
- **The item was deleted, maybe in a drawer.** After the item unmounts, `focusAfterDeleteId` gets focus. The drawer's own return would pick the row that is about to go. **To be probed** in a browser before B is built.

**The list (A).** One small JSON schema (8 fields), renderers for status, message, sender, organisation, module, visibility and images, and the four select filters. Sorting, search and export are off, because the source's service has none of them. `rowCount` comes from `totalCount`. The empty text goes in `t["table.noResults"]`, so the filters stay. Resources are merged: the provider's, then `gridResources`, then our column names and empty text. English is **not** merged in: the grid falls back key by key, and a translated grid must not get an English "Total" (`feedbackListGridConfig` alone cannot read the provider, so its caller passes them). The grid is keyed by `view`, as in the source, so each view gets its columns. It stays in default URL mode, because a prefix would break the source's saved links.

Conditions kept from the source:

- The view switch shows only with more than one view.
- The visibility filter is not in "Shared"; the module filter needs options; the organisation filter needs `access.canFilterByOrganisation` **and** options.
- A sender is a link only when the reference is a GUID, else plain text. The user's own rows say "You".
- The message's text is hidden when it equals the title (both trimmed).
- **The sender chip** shows when `query.filterCreatorUserId` is set outside "Mine". Its name comes from a row by that sender, else the general words. Its link keeps the other filters. It is needed because the grid's reset drops only the configured filters.

**Server and client.** The four `lib` modules import other `lib` modules and types only. From B, `lib/feedback-item` also loads `page-notes-text`, the one larger run-time import; it has no DOM access.

**Where the example lives.** `src/test/examples/feedback-screens.example.tsx`. `src/test` is type-checked (`tsconfig.json:23`), but it is not built (`tsup.config.ts:48`) and not exported (`scripts/exports.mjs:34`). A test renders it, and the wiring doc links to it. If the proposed `examples/` app comes, the file moves there.

**`feedback-wiring.md`** covers, per release:

- **A:** the capabilities table: what each one opens, which four include the base permission, and that an app without an item page leaves `canOpen` off. Id format, `basePath`, the server page (read the query, load, render), the gate (its callback answers `isEnabled === true`), `localization`, label and grid texts, a `<Suspense>` for static pages, and which URL keys are taken.
- **B:** the client component around the item view, the callbacks and their contract, image and file routes (raster types only, a download header), `sentFromHref` must be a checked path of the app, the drawer and its page, **the empty parallel-route page at the list's address** (without it Next.js keeps the drawer open after a delete), the region for focus after a delete, `Toaster` in the layout, and "Show on page".

## 8. OSS used, and files

No new dependency. Used as installed: `@tanstack/react-table` through the grid; `radix-ui` through `Select`, `Dialog`, `AlertDialog`, `Sheet` and `DropdownMenu`; `sonner` through `components/sonner` (as in `file-uploader.tsx:26`); `next/link` (as in `month-calendar.tsx:4`); `Intl.NumberFormat`.

| Release | File | Lines, about |
|---|---|---|
| A | `src/lib/feedback-access.ts`, `-list-query.ts`, `-labels.ts`, `-item.ts` | 170, 130, 105, 60 |
| A | `src/custom/feedback-list.tsx`, `-sender-chip.tsx` | 320, 40 |
| A | `docs/components/feedback-list.md`, `docs/components/feedback-wiring.md`, `README.md` links | 230 |
| A | `src/test/examples/feedback-screens.example.tsx` | 90 |
| B | `src/custom/feedback-item-view.tsx`, `-item-files.tsx`, `-item-notes.tsx` | 330, 240, 110 |
| B | `src/custom/feedback-status-select.tsx`, `-issue-link-dialog.tsx`, `-reply-box.tsx`, `-item-sheet.tsx` | 80, 130, 90, 40 |
| B | `src/lib/feedback-action.internal.ts`, `src/hooks/use-focus-after-removal.internal.ts` | 30, 50 |
| B | added to `src/lib/feedback-item.ts`, `-labels.ts` (thread and item labels); `locale` in `src/lib/utils.ts` | 220, 140, 15 |
| B | `docs/components/feedback-item-view.md`; the wiring doc and the example extended | 280 |

`package.json` changes through `pnpm exports`. `CHANGELOG.md` is written in each release PR.

## 9. Tests and verification

Ported from the source (its runner is Vitest, ours is Jest). Counts are the test cases in the source's files.

| Release | Test file | From |
|---|---|---|
| A | `feedback-access.test.ts` | access (26), gate (9). Fixtures become capabilities; the root-permission cases stay with the source's mapping function, and the gate cases about the shape of the service's answer with its function that makes a boolean of it |
| A | `feedback-list-query.test.ts` | list query (22) |
| A | `feedback-list-query.test.ts`, `feedback-item.test.ts` | item: the id check (1 of 25); module names (2 of 7) |
| B | `feedback-item.test.ts`, extended | item: thread (7) and issue link (4); attachment: kind, is-text and name (8 of 13); notes: reading, message text and pictures (12 of 15) |
| B | `format-bytes.test.ts` | attachment: size (4 of 13), for `locale`. The case for a size that is not a size becomes a test of the files section. The library's old cases stay as they are |
| B | `feedback-item-focus.test.tsx`, `feedback-item-notes.test.tsx` | focus (15) and delete (3); note page (4) |
| B | `fill-template.test.ts`, new | item: `fillText` (1), plus a value that holds `{1}` or `$&` |

Stay in the source: item (12: addresses, redirect, cross-site check, interception marker), attachment (1: file path), notes (3: labels), module names (5), and every feedback test file not named here.

New tests:

- **A, `feedback-rules-server.test.ts`** (Node, React's `react-server` build, as in `react-server-components.test.tsx`): the four modules load and run, and neither they nor the modules they import at run time have `"use client"`. Runs again in B over the added rules.
- **A, `feedback-list.test.tsx`:** columns per view; "You"; sender link with kept filters; no link without `canOpenItem`; `aria-current` on the view; filters present when nothing matches; empty texts; every condition in section 7, both ways; the chip with and without a matching row, absent in "Mine", its link keeps the other filters; provider resources kept, and a provider without `pagination.totalItems` shows no "Total"; labels passed in, in part and as `undefined`; a hostile title stays text; unknown status.
- **A, `feedback-screens-example.test.tsx`:** the example renders and its links work. Extended in B.
- **B, one file per component:** each action callback resolves, fails with and without a `message` (toast, no toast), and **rejects**; double clicks; Ctrl+Enter, and Enter while composing text; an action without a callback is hidden; no remove button on a picture without `viewImages`; issue link checks; Cancel returns focus.
- **B, a failed file read:** `noText`, `message`, rejected, and `{ ok: false }` alone; no toast in any of them, and each can be read again. A size that is negative or not finite is left out.
- **B, focus:** after removing an image and a file (a middle one, the last, the only one), **on the page and inside `FeedbackItemSheet`**; focus the user has moved stays; after a delete.
- **B, after a successful delete, before the item unmounts:** a second delete and a reply call nothing.

**Commands:** the checks in `AGENTS.md`, for each release. **In a browser,** in a throwaway Next.js app outside the repository that installs the packed tarball, uses made-up data and is **not** built from the source app:

1. The list as a server component: every view, each filter, paging, Back, a sender link, a reload. No hydration warning.
2. 375 px and 1280 px, light and dark, `dir="rtl"`, English defaults and passed-in labels, a very long title and name.
3. Keyboard only: views, filters, rows. A screen reader says the current view and the empty text.
4. B: the item as a page and as a drawer over the list; reply, status, issue link, remove an image and a file, delete; each once with the network off. Watch focus after every close and, in the drawer, after an image and a file are really gone.
5. B: the drawer at 375 px, and the notes column in a window 500 px high.

**In the source app,** by its team, before its pull request merges: its own tests, and the list side by side with the old one.

## 10. Risks

| Risk | Handling |
|---|---|
| A wrong capability mapping shows an action that the service refuses | Missing means "no"; the doc has a table; the service checks every call. The source keeps its permission tests on its own mapping function |
| Text and links written by senders | Drawn as text only (A and B). B: the issue link is an anchor only when it is `http(s)` without a user name; `sentFromHref` is the app's checked path; notes pictures are raster only |
| The two releases drift from the source while they are built | Copy the source again at the start of each release and compare with this inventory. The item's rules exist only in the source until B, so there are never two copies to keep equal |
| Between A and B, the source's item screen uses our access rules with its own helpers | It only follows renamed fields, which its type check finds; its item tests run in its pull request for A |
| Status colours: the `Planned` badge uses the `purple` variant, which has fixed palette colours | Kept: it is an existing `Badge` variant and the source's look. Contrast is checked in the browser step |
| Focus in a drawer does not work as planned after a removal or a delete | Both probed before B is built. Fallback for the delete: the app focuses its region after the navigation |

## 11. Custom code that needs approval

| Piece | Size, about | Options checked |
|---|---|---|
| The rules and list labels in `lib/feedback-*` (A) | 465 lines | None in OSS: they are this feature's rules. `getGridUrlParams` reads paging and filters, but does not drop unknown values or cap the page size, and pulls grid code into a pure module |
| `FeedbackList`, its presets, the view switch and the sender chip (A) | 360 lines | `MasterDataGrid` draws the table; this is its configuration and the row above it. View switch: `ToggleGroup` (decision 1) |
| The item's rules and labels in `lib/feedback-item` and `-labels` (B) | 220 and 140 lines | None in OSS. `parsePageNotesText` reads the notes and `fillTemplate` fills the texts |
| `locale` in `formatBytes` (B) | 15 lines | `Intl.NumberFormat` with `unit` does not choose the unit by size |
| Item screen and its parts (B) | 1,020 lines | `FeedbackThread`, `FeedbackNotesView`, `Select`, `Dialog`, `Sheet` and `useConfirm` do the drawing |
| `use-focus-after-removal` (B) | 50 lines | `dialog-focus.md` leaves this case to the caller; Radix only moves focus to the dialog's container |
| `feedback-action` (B): a rejected call becomes a failed one | 30 lines | none needed beyond `try`/`catch`; shared so that five callers behave the same |

## 12. Decisions

1. **The view switch.** The agreed terms name `ToggleGroup`; the source uses links.
   - **Links in a `nav`, with the source's look (recommended):** a muted bar with the current view raised, written with theme tokens (`bg-muted`, `bg-background`), not `toggleVariants`. Each view has an address: it opens in a new tab, works before JavaScript loads, and says "current page". A `ToggleGroup` item is a radio button, and Space does not follow a link inside it.
   - `ToggleGroup` that navigates on change: the shared component as it is, but the views stop being links.
2. **Shape of the labels.**
   - **Typed, nested names, such as `views.mine` (recommended).** Like our other feedback parts, and a misspelt name fails the type check. The source writes one mapping per release (about 40 and 75 lines).
   - Flat keys such as `"View.mine"`, as in the source's text files: no mapping there, but its naming becomes our public API.
3. **Confirming a delete or removal (B).**
   - **`useConfirm`, with a provider inside the item view (recommended).** No dialog of our own, and the app mounts nothing. The dialog closes before the request ends; a failure shows a message.
   - Move the source's dialog: it stays open and busy while the request runs, but it is a third confirm dialog in the library (about 80 lines).
4. **Who shows a failed request (B).**
   - **Either, by what the callback returns (taken, after the source app's team objected to the first version).** `{ ok: false, message }`: the library shows a toast. `{ ok: false }`: the app has shown its own error, which can carry more, such as a reference to copy. A rejected request shows `labels.noAnswer`, so it cannot stay silent. The wiring doc says that `{ ok: false }` alone shows nothing. This is for `FeedbackActionResult` only; a failed file read is told inline (section 5).
   - Always the library, with the `message`: one behaviour in every app, but a poorer error than the source shows on its other screens.
   - The app, as `MasterDataGrid`'s `onRowSave` does: the source keeps its toast, but an app that forgets shows nothing.
5. **The page side of "Show on page" and the launcher's wiring (about 530 and 850 lines in the source).** The agreed terms name neither.
   - **Leave them in the app (recommended).** The screens work without them, and the wiring doc says what is needed. Look again when a second app wants them.
   - A release C with the replay run, the link rules and the upload order: less code for a second app, but one more pull request in the source app.

**Taken on 2026-12-24:** the recommended option of 1, 2, 3 and 5, and the changed option of 4. 1 is a small change to the agreed terms (the look stays, the control is a list of links), so the source app's team is told before A starts.
