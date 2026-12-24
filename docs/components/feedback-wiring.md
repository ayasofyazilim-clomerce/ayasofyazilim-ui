# Feedback wiring

What an app must provide to show its users the feedback they sent. The library has the rules and the screens; the app
has the sign-in, the permissions, the service and the pages' addresses.

A complete example with made-up data is in
[`src/test/examples/feedback-screens.example.tsx`](../../src/test/examples/feedback-screens.example.tsx). It is
type-checked and runs in the tests. Its client component for one item is in
[`feedback-item-screen.example.tsx`](../../src/test/examples/feedback-item-screen.example.tsx).

| The app provides | The library has |
| --- | --- |
| what the user may do, as [capabilities](#1-capabilities) | `lib/feedback-access`: the views and actions that follow from it |
| [the page](#2-the-list-page): it reads the address and loads the rows | `lib/feedback-list-query`: the checked query |
| translations, names of modules and organisations | [`FeedbackList`](feedback-list.md) and its English texts |
| [the item page](#4-the-item-page): it loads one item, with a callback per action | [`FeedbackItemView`](feedback-item-view.md) and `lib/feedback-item` |
| routes for [pictures and files](#pictures-and-files) | |
| whether feedback is on | [`isFeedbackAvailable`](#3-the-feedback-button), for the button |

The `lib/feedback-*` modules have no `"use client"`, so server pages and route handlers can call them.

## 1. Capabilities

Write one function that turns the app's permissions into `FeedbackCapabilities`. What is missing is a "no".

| Capability | What it opens |
| --- | --- |
| `canSeeOwn` * | the items the user sent, and the ones made public in their organisation |
| `canSeeOrganisation` * | every item of their organisation; this makes them someone who manages feedback |
| `canSeeAll` * | every item of every organisation, with the Organisation filter; this too |
| `canSend` * | the feedback button; with `canSeeOwn`, also a Mine view for a user with `canSeeAll` |
| `canList` | the list. It needs one of the three `canSee…` too |
| `canOpen` | an item's page, from the list or by a link |
| `canReply` | a reply to any item, for someone who manages |
| `canReplyOwn` | a reply to an item the user sent |
| `canSetStatus`, `canSetIssueLink` | the status and the issue link, for someone who manages |
| `canDelete`, `canDeleteImages`, `canDeleteFiles` | removing: for someone who manages, or on an item the user sent |
| `canViewImages`, `canDownloadFiles`, `canReadFiles` | the pictures and files of an item |

\* **These four must include the app's base permission for feedback, if it has one.** The rules cannot check it.

```ts
const base = has("feedback");

const can: FeedbackCapabilities = {
  canSeeOwn: base,
  canSeeOrganisation: base && has("feedback.organisation"),
  canSend: base && has("feedback.send"),
  canList: base,
};
```

- **Leave `canOpen` off while the app has no item page.** The rows then have no link.
- `feedbackAccess(can)` gives what the list needs. `feedbackItemActions(can, isFeedbackAuthor(userId, creatorUserRef))`
  gives what the user may do with one item, and `canOpenFeedbackItem(can)` guards its page.
- These rules only decide what to show. **The service must check every call itself.**

## 2. The list page

A server page reads the address, loads the rows and renders:

```tsx
export default async function Page({ params, searchParams }) {
  const { lang } = await params;
  const user = await getUser();
  const access = feedbackAccess(capabilitiesOf(user));
  const { view, query } = feedbackListQuery({
    params: await searchParams,
    access,
    userId: user.id,
  });
  if (!view) return <NoAccess />;

  const { items, totalCount } = await listFeedback(query);
  return (
    <FeedbackList
      items={items}
      totalCount={totalCount}
      access={access}
      view={view}
      query={query}
      basePath={`/${lang}/feedback`}
      currentUserRef={user.id}
      localization={localization}
      labels={labels}
    />
  );
}
```

- **The query.** `feedbackListQuery` drops what it does not know or the user may not use, and keeps the page size
  between 1 and 100. Send `query` to the service as it is: `status`, `module`, `visibility`, `filterCreatorUserId`,
  `filterTenantId`, `skipCount` and `maxResultCount`. In Mine the sender is always the user; without a user id, Mine
  asks for an id that nobody has, so it is empty.
- **Ids are GUIDs in lower case**, for items, users and organisations. The query writes them that way, and compares them
  that way with `creatorUserRef`. A sender whose reference is not a GUID is plain text, not a link.
- **`basePath`** is the page's path with the language, without a slash at the end. An item opens at `${basePath}/${id}`.
  `feedbackListHref({ basePath, view, keep })` builds an address of the list for a link elsewhere.
- **`localization`** is the one `MasterDataGrid` takes: `lang`, `locale` and `timeZone`.
- **URL keys.** The list owns `view`, `status`, `module`, `visibility`, `filterCreatorUserId`, `filterTenantId`,
  `skipCount` and `maxResultCount`, without a prefix. Do not use them for something else on that page.
- **The page is not kept over a reload.** Views and filters are. The page and the page size are not: after a reload, a
  link or Back from an item, the list starts at page one with 10 rows. That is how `MasterDataGrid` works with these keys.
- **Errors, loading and no access** are the app's own screens.
- **A statically rendered page** needs a `<Suspense>` boundary around the list, because the grid reads the URL. The
  page above reads `searchParams`, so it is dynamic and needs none.

### Texts

Every text has an English default. Pass translations as `labels` (see [FeedbackList](feedback-list.md#texts)). The
grid's own texts come from a `MasterDataGridResourcesProvider` above the page, or from `gridResources`. An app with
neither gets the grid's English, except that the number of items stands without a word: pass `pagination.totalItems` for it.

## 3. The feedback button

Ask `isFeedbackAvailable` before you render [FeedbackLauncher](feedback-launcher.md):

```ts
const show = await isFeedbackAvailable({
  enabled: feedbackIsSwitchedOn,
  canSend: Boolean(can.canSend),
  getAvailability: async () => (await askService()).isEnabled === true,
});
```

The service is asked only when the first two allow it. Any answer other than `true`, and a call that fails, count as
off.

## 4. The item page

### The server page

It checks the id and the access, loads the item and passes **plain data** to a client component of the app:

```tsx
export default async function Page({ params }) {
  const { lang, id } = await params;
  const user = await getUser();
  const can = capabilitiesOf(user);
  if (!canOpenFeedbackItem(can) || !isFeedbackId(id)) notFound();

  const item = await loadFeedback(id);
  return (
    <FeedbackItemScreen
      item={item}
      actions={feedbackItemActions(
        can,
        isFeedbackAuthor(user.id, item.creatorUserRef)
      )}
      currentUserRef={user.id}
      notes={readFeedbackNotes(item.text)}
      listHref={`/${lang}/feedback`}
    />
  );
}
```

`FeedbackItemDetail` in `lib/feedback-item` is the shape of `item`. Turn `canOpen` on when this page exists.

### The client component

The props of [FeedbackItemView](feedback-item-view.md) are functions, which a server page cannot pass. So the app has a
small `"use client"` component with the callbacks, `formatTime` and the addresses:

```tsx
"use client";

export function FeedbackItemScreen({ item, listHref, ...data }) {
  const router = useRouter();
  return (
    <FeedbackItemView
      {...data}
      item={item}
      onReply={async (text) => {
        const answer = await sendReply(item.id, text);
        if (!answer.ok) return { ok: false, message: answer.message };
        router.refresh();
        return { ok: true };
      }}
      onDelete={() => deleteFeedback(item.id)}
      onDeleted={() => {
        router.push(listHref);
        router.refresh();
      }}
      focusAfterDeleteId="feedback-content"
      // formatTime, locale, imageHref, fileHref and the other callbacks
    />
  );
}
```

- **What a callback answers.** `{ ok: true }` when it worked, after it has asked for fresh data.
  `{ ok: false, message }` shows `message` as a toast. **`{ ok: false }` alone shows nothing**: use it when the app has
  shown its own error. A callback that rejects, such as a server action without a connection, shows `labels.noAnswer`.
  [Reading a file](feedback-item-view.md#reading-a-file) has its own answers.
- **A status that was saved without an answer.** The select shows the old status until the page loads the item again.
- **Toasts** need a `Toaster` from `components/sonner` in the layout.
- **Focus after a delete.** Give an element of the layout around the list and the item an `id` and `tabIndex={-1}`, and
  pass the id as `focusAfterDeleteId`.
- **`sentFromHref`** makes the page an item was sent from a link. The sender's browser wrote that address, so check
  first that it is a path of your app: `//other.example` and `/.//other.example` leave it.

### Pictures and files

`imageHref` and `fileHref` give addresses of the app, such as route handlers that check the user and redirect to a
short-lived link.

- Serve **raster pictures only** (PNG, JPEG, WebP, GIF). An SVG that opens in a tab can run scripts as your app.
- Send files with `Content-Disposition: attachment`, so that the browser saves them.

### The drawer

To open an item over the list, use Next.js parallel and intercepting routes, and render the same client component inside
a [`FeedbackItemSheet`](feedback-item-view.md#the-drawer), with `variant="drawer"` and `router.back()` in `onClose`:

```text
feedback/
  layout.tsx            renders children and modal, in the element with the id
  page.tsx              the list
  [id]/page.tsx         the item as a page: a link or a reload
  @modal/
    default.tsx         returns null
    page.tsx            returns null: see below
    (.)[id]/page.tsx    the item in the drawer: a click on a row
```

**`@modal/page.tsx` is needed.** Without a page for the list's own address, Next.js keeps the drawer open after a
delete.

### Show on page

An item with notes can offer to put them back on the page they were made on. Pass `showOnPage={{ path, onShow }}`:
`path` is the address the item was sent from, and `onShow` opens it. The link shows on the notes made on that page.
Opening the page and drawing the notes there is the app's part, with
[Show on page](page-notes-replay.md).
