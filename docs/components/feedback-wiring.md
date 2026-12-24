# Feedback wiring

What an app must provide to show its users the feedback they sent. The library has the rules and the screens; the app
has the sign-in, the permissions, the service and the pages' addresses.

A coding agent that connects Feedback to an app starts at [For coding agents](#for-coding-agents).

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
- **The names in the filters.** `moduleOptions` (the parts of the app) and `organisationOptions` are lists of
  `{ value, label }`. The Module and Organisation filters show only when their list has something in it.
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

`enabled` is the app's own switch; pass `true` if it has none. The service is asked only when the first two allow it. Any
answer other than `true`, a call that fails, and no answer within three seconds (`timeoutMs`) count as off. Put a
`<Suspense>` boundary around the button, so that the page does not wait for the answer.

## 4. The item page

### The server page

It checks the id and the access, loads the item and passes **plain data** to a client component of the app:

```tsx
export default async function Page({ params }) {
  const { lang, id } = await params;
  const user = await getUser();
  const can = capabilitiesOf(user);
  if (!canOpenFeedbackItem(can) || !isFeedbackId(id)) notFound();

  // `null`: there is no such item, or this user may not see it.
  const item = await loadFeedback(id);
  if (!item) notFound();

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
      onDeleted={({ stillShown }) => {
        // Not when the user has gone to another page in the meantime.
        if (stillShown) router.push(listHref);
        router.refresh();
      }}
      focusAfterDeleteId="feedback-area"
      // formatTime, locale, imageHref, fileHref and the other callbacks
    />
  );
}
```

- **What a callback answers.** `{ ok: true }` when it worked, after it has asked for fresh data. `onDelete` is
  different: it must not ask for fresh data, or the page shows "not found" before `onDeleted` can leave it.
  `{ ok: false, message }` shows `message` as a toast. **`{ ok: false }` alone shows nothing**: use it when the app has
  shown its own error. A callback that rejects, such as a server action without a connection, shows `labels.noAnswer`.
  [Reading a file](feedback-item-view.md#reading-a-file) has its own answers.
- **The same `item` object until it loads again.** Rename the service's fields on the server, not in this component: a new
  object on each render makes the status select show the old status after a change.
- **A status that was saved without an answer.** The select shows the old status until the page loads the item again.
- **Toasts** need a `Toaster` from `components/sonner` in the layout.
- **Focus after a delete.** Give an element of the layout around the list and the item an `id` and `tabIndex={-1}`, and
  pass the id as `focusAfterDeleteId`.
- **`sentFromHref`** makes the page an item was sent from a link. The sender's browser wrote that address, so check
  first that it is a path of your app: `//other.example` and `/.//other.example` leave it.

### Pictures and files

`imageHref` and `fileHref` give addresses of the app, such as route handlers that check the user and redirect to a
short-lived link. They check the capability too: `canViewImages` for a picture, `canDownloadFiles` for a file.

- Serve **raster pictures only** (PNG, JPEG, WebP, GIF). An SVG that opens in a tab can run scripts as your app.
- Send files with `Content-Disposition: attachment`, so that the browser saves them.
- **Uploads through a server action** fail above 1 MB by default in Next.js. Set
  `experimental.serverActions.bodySizeLimit` to the service's largest file and a little more, and send **one file per
  call**: the limit counts the whole request. If the app has a
  `proxy.ts`, set `experimental.proxyClientMaxBodySize` too: its default is 10 MB. A small test file does not show this.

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

## For coding agents

You were asked to connect Feedback to a Next.js app. Read this whole file first, then follow this section from top to
bottom. The parts above say how each piece works; this section says what to do, in which order. The complete example,
which is type-checked and tested:

- [the two pages and the capabilities](https://github.com/ayasofyazilim-clomerce/ayasofyazilim-ui/blob/main/src/test/examples/feedback-screens.example.tsx)
- [the client component for one item](https://github.com/ayasofyazilim-clomerce/ayasofyazilim-ui/blob/main/src/test/examples/feedback-item-screen.example.tsx)
- [the service it talks to](https://github.com/ayasofyazilim-clomerce/ayasofyazilim-ui/blob/main/src/test/examples/feedback-service.example.ts), which is made up: do not copy it

In the tables, `ui` stands for `@ayasofyazilim-clomerce/ui`.

### Before you start

Check these. **If one is missing, stop and tell the person which one.** Do not work around it.

1. **Versions.** App Router, `next` `^16.2.10`, `react` and `react-dom` `^19.1.1`, `tailwindcss` and
   `@tailwindcss/postcss` `^4.1.11`, `next-themes` `^0.4.6`, `zod` `^4.1.13`.
2. **The package.** `@ayasofyazilim-clomerce/ui`, from the first release that has `FeedbackItemView`: its `package.json`
   then has `./custom/feedback-item-view` under `exports`. It comes from GitHub Packages, which needs a token with
   `read:packages`, also for a public package. [Install](https://github.com/ayasofyazilim-clomerce/ayasofyazilim-ui/blob/main/README.md#install) has the steps and the CSS imports. The
   person sets the token up on their machine; never ask them to paste it.
3. **The backend calls.** Look for them in the app's API client or the service's API description:

| Call | Needed for | It takes or gives |
| --- | --- | --- |
| list items | the list | takes `FeedbackListQuery`; gives a page of `FeedbackListItem` and the total count |
| one item by id | the item page | gives `FeedbackItemDetail` |
| is Feedback on | the button | a yes or no |
| send an item | the button | title, text and visibility (`Public` or `Private`); gives the new item's id |
| add a picture or a file to an item | attachments of the button | |
| reply, set the status, set the issue link | those actions | the item's id and the new value |
| delete an item, a picture, a file | those actions | the ids |
| get a picture, get a file, get a file's text | showing, downloading and reading them | the ids |
| organisations and parts of the app, with their names | the Organisation and Module filters | ids and names; the parts may be a fixed list |

The first four are required. Without one of the others, tell the person, and leave its callback and its capability out if
they want to go on: the action then does not show. The types are in `ui/lib/feedback-list-query` and
`ui/lib/feedback-item`. Statuses are `New`, `UnderReview`, `Planned`, `Done` and `Declined`.

**Compare the service's field names with the library's, one by one.** Almost every field is optional, so TypeScript does
not report a field with another name: its place on the screen just stays empty. Map the names in one place, on the server.
Look at these first:

| The library's name | What it is |
| --- | --- |
| `module` | the part of the app; also in the list query |
| `tenantName`, and `filterTenantId` in the query | the organisation |
| `creatorUserRef`, `creatorDisplayName` | the sender's user id and name |
| `issueLink` | the address of the issue |
| `url`, `page` | the address and the name of the page it was sent from |
| `replies`, `statusChanges`, `images`, `attachments` | the lists of an item; look at the fields of their entries too |

### Find in the app first

Find how the app does each of these, and use that. **Do not add a second way.**

- Who is signed in, and the user's id. It must be the same id that the items carry (see [ids](#2-the-list-page)).
- How a page or a menu item checks a permission.
- How it calls its backend: server actions, a generated client, route handlers; and how it shows a failed call.
- Languages: the `lang` in the address, where translations are, the user's locale and time zone.
- Its menu, and the layout that every signed-in page has.
- A list page and a detail page that exist already. Put the new files where theirs would be, with the same names.

### Ask the person

Ask only what the code cannot answer, in one message:

- **Which permission opens which capability** of [the table](#1-capabilities), and which of them is the base permission.
  **Never guess a permission**, also when a name looks right. Propose a full table and let the person confirm it.
- Which parts of the app an item can belong to, if the service has no list of them, and which page belongs to which part.
- Whether a user may choose Public, and which visibility is chosen at first.
- Where the button goes: a corner, or the header.
- Where the list goes in the menu.
- Whether an item opens as a page only, or also in a drawer over the list.
- Whether they want [Show on page](#show-on-page). It is not in the steps below.
- Whether the list and the items stay open when Feedback is switched off. `isFeedbackAvailable` is for the button only.

### Steps

Finish and check each step before the next one. The file names are examples: follow the app's own.

| # | Make | Import from ui | Check |
| --- | --- | --- | --- |
| 1 | `feedback-capabilities.ts`: permissions to `FeedbackCapabilities`, [as above](#1-capabilities). Leave `canOpen` out for now | `type FeedbackCapabilities` from `ui/lib/feedback-access` | A test: no permission gives `feedbackAccess(can).canList === false`; so does every permission without the base one |
| 2 | `[lang]/feedback/page.tsx`: [the list page](#2-the-list-page), and its menu item | `FeedbackList` from `ui/custom/feedback-list`; `feedbackAccess` from `ui/lib/feedback-access`; `feedbackListQuery` from `ui/lib/feedback-list-query` | Items show. A filter, the next page and each view work |
| 3 | `[lang]/feedback/[id]/page.tsx`: [the server page](#the-server-page), and `feedback-item-screen.tsx`: [the client component](#the-client-component), without callbacks yet. Then turn `canOpen` on | `canOpenFeedbackItem`, `feedbackItemActions` and `isFeedbackAuthor` from `ui/lib/feedback-access`; `isFeedbackId` from `ui/lib/feedback-list-query`; `readFeedbackNotes` from `ui/lib/feedback-item`; `FeedbackItemView` from `ui/custom/feedback-item-view` | A row opens its item. An id that is not one gives the app's "not found" |
| 4 | Route handlers for [pictures and files](#pictures-and-files) | none | A picture shows and a file downloads; signed out, neither does |
| 5 | The callbacks in `feedback-item-screen.tsx`, and an `id` with `tabIndex={-1}` in the layout for `focusAfterDeleteId` | `type FeedbackActionResult` and `type FeedbackReadResult` from `ui/custom/feedback-item-view`; `Toaster` from `ui/components/sonner`, unless the app has it | Each action works and its result shows without a reload |
| 6 | [The drawer](#the-drawer), only if the person wants it | `FeedbackItemSheet` from `ui/custom/feedback-item-sheet` | A click on a row opens the drawer, a reload shows the page, and a delete closes the drawer |
| 7 | [The button](#3-the-feedback-button): a server component that asks `isFeedbackAvailable`, and a client component with the launcher, once, in the layout of the signed-in pages | `isFeedbackAvailable` from `ui/lib/feedback-access`; `FeedbackLauncher` from `ui/custom/feedback-launcher` | What you send is in the list under Mine |
| 8 | The texts of every language the app has | `type FeedbackLabelsInput`, `type FeedbackListLabels` and `type FeedbackItemLabels` from `ui/lib/feedback-labels`; `type FeedbackLauncherLabels` from `ui/custom/feedback-launcher` | No English is left on the screens in another language |

Notes on the steps:

- **2 and 3: plain data only.** `FeedbackList` has no function props, so the server page renders it directly.
  `FeedbackItemView` has, so it needs the client component.
- **5: what a callback answers** is [above](#the-client-component). Use the app's own way to show errors if it has one,
  and then answer `{ ok: false }`; else answer with the `message`.
- **7: the launcher.** `onSubmit(draft, images, files)` saves the item first, then uploads the images and files to it, and
  resolves with `{ ref, failed }`: the new id and the `File` objects that did not upload. It must reject when the item was
  not saved. Send `composeFeedbackText(draft)` from `ui/lib/feedback-compose` as the text, not `draft.text`, which leaves
  out the notes made on the page. The draft does not know where it was made: add the page's path and its part of the app
  yourself. Pass `visibilityOptions` with the values `Public` and `Private`, and `defaultVisibility`.
- **7: the service's limits.** Pass `maxImages`, `maxImageBytes`, `acceptedImageTypes`, `maxFiles` and `maxFileBytes`: the
  defaults (5 images, 10 files, 10 MB each) may be more than the service takes. Pass `acceptedFileTypes` only if it takes
  files and this user may add them; without it there is no "Attach a file". For a user who may not add pictures pass
  `maxImages={0}`: "Add image" then stays, but is disabled. `textMaxLength` (4000) and `titleMaxLength` (80) must fit the
  service too. See also
  [the size of uploads](#pictures-and-files).
- **7: the corner.** The button lies over the page. Give the pages enough space at the bottom, so that it does not cover
  the last control, such as the paging of a list. Everything else is in
  [the launcher's guide](https://github.com/ayasofyazilim-clomerce/ayasofyazilim-ui/blob/main/docs/components/feedback-launcher.md).
- **8: labels.** Pass them as `labels`; the types name every text. What is left out stays English. The names of statuses
  are in both the list's and the item's labels: use one translation for both. **The grid has its own texts** (filters,
  paging, about 90): if the app has no `MasterDataGridResourcesProvider`, translate them too, see [Texts](#texts).

### Never

- Copy the library's components or this example's service into the app, or change them there. If something does not fit,
  tell the person.
- Leave a check out of the service because the screen hides the action. The screen only decides what to show.
- Put a token, a password or an internal address in code, in a log or in a browser bundle.
- Invent a backend call, a permission, a prop or a label. If TypeScript does not know it, it is not there.
- Silence a type error with `any` or `@ts-ignore`.

### Done when

Run the app and go through this list. Report each line as passed, failed or not checked, and say why.

- [ ] The app's own type check, lint, tests and build pass.
- [ ] A user with permission sends an item, finds it in the list, opens it and replies.
- [ ] Someone who manages feedback changes a status, removes a file, and deletes a **test** item that you made.
- [ ] A user **without** permission sees no menu item and no button. The list's address and an item's address, typed in,
      show the app's "no access" or "not found". The backend refuses the calls too, when they are made directly.
- [ ] A user who sees only their own items cannot open someone else's private item by its address.
- [ ] A **failed call** (stop the backend, or go offline in the browser's tools) shows an error once, the reply that was
      typed stays, and it can be sent again.
- [ ] **Feedback switched off:** the button is gone, also when the service does not answer. The pages do what the person
      chose.
- [ ] Every language, light and dark, a phone's width, and the keyboard alone. One known limit: after a reply or a new
      status in the drawer, closing it does not bring the focus back to the row, because the grid has drawn its rows anew.
- [ ] No secret and no made-up data in the changes.

Then tell the person what you made, which permission opens which capability, and what is left.
