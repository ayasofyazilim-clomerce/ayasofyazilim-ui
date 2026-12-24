# FeedbackList

`FeedbackList` from `@ayasofyazilim-clomerce/ui/custom/feedback-list` is the screen that lists sent feedback: the
views the user has (Mine, Shared with everyone, Whole organisation, All organisations), a line that says what the
current one holds, and the items in a [MasterDataGrid](master-data-grid.md) with server filters and paging.

It fetches nothing and knows no permission names. The app says what the user may do, loads the rows and passes both.
None of its props is a function, so a server page can render it directly. The whole setup, step by step, is in
[Feedback wiring](feedback-wiring.md).

## When to use

- A page where people find the feedback they sent, and where admins find everyone's.
- Not for one item with its conversation: use [FeedbackItemView](feedback-item-view.md).
- Not to send feedback: use [FeedbackLauncher](feedback-launcher.md).

## Example

```tsx
import { FeedbackList } from "@ayasofyazilim-clomerce/ui/custom/feedback-list";

<FeedbackList
  items={items}
  totalCount={totalCount}
  access={access} // from feedbackAccess
  view={view} // from feedbackListQuery, as is query
  query={query}
  basePath="/en/feedback"
  currentUserRef={user.id}
  localization={{ lang: "en", locale: "en-GB", timeZone: "Europe/London" }}
/>;
```

## Props

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `items` | `FeedbackListItem[]` | required | The rows of this page. Its type is in `lib/feedback-item`. |
| `totalCount` | `number` | required | How many items the query matches on all pages. |
| `access` | `FeedbackAccess` | required | From `feedbackAccess` (`lib/feedback-access`). |
| `view`, `query` | `FeedbackView`, `FeedbackListQuery` | required | From `feedbackListQuery` (`lib/feedback-list-query`). |
| `basePath` | `string` | required | The list's path, without a slash at the end. An item opens at `${basePath}/${id}`. |
| `currentUserRef` | `string \| null` | none | The user's id. Their own rows say "You". |
| `localization` | `Localization` | required | Dates and numbers, as in `MasterDataGrid`. |
| `moduleOptions` | `{ value, label }[]` | none | The Module filter, and the names in the Module column. Without it there is no filter and the column shows the raw value. |
| `organisationOptions` | `{ value, label }[]` | none | The Organisation filter. It shows only to a user who sees every organisation. |
| `labels` | part of `FeedbackListLabels` | English | See [Texts](#texts). |
| `gridResources` | `Partial<MasterDataGridResources>` | the provider's | The grid's own texts, such as "Rows per page". |
| `actions` | `ReactNode` | none | At the end of the row of views, such as a button. |
| `notice` | `ReactNode` | none | Between the line about the view and the table. |

## What it does

- **Views** are links with an address (`?view=mine`), shown when the user has more than one. The current one has
  `aria-current="page"`. Another view starts without filters.
- **Columns.** Sender is not in Mine. Organisation is only in All organisations.
- **Filters:** status, module, who can see it (not in Shared, which holds public items only) and organisation. They stay
  on screen when nothing matches.
- **A sender's name** narrows the list to that person and keeps the other filters. A chip then names the sender and
  removes them. It is separate from the filters: the grid's Reset filters does not clear it. When no row on the page
  gives the name, the chip says "Sent by the chosen person".
- **The message** shows under the title, unless the two are the same.
- **A status it does not know** shows its raw name in gray.
- Titles, messages and names are shown as plain text, each in its own direction (`dir="auto"`).

There is no sorting, search or export: the list is newest first, as the service gives it.

## Texts

`labels` takes any part of `FeedbackListLabels`, at every level. A missing or `undefined` text keeps its English
default. `DEFAULT_FEEDBACK_LIST_LABELS` in `lib/feedback-labels` has them all.

```tsx
<FeedbackList
  {...props}
  labels={{
    views: { mine: "Benim gönderdiklerim" },
    statuses: { New: "Yeni", Done: "Tamamlandı" },
    sentBy: "Gönderen: {0}", // {0} is the name
  }}
/>
```

The grid's own texts come from its `MasterDataGridResourcesProvider`, with `gridResources` over them. The column names
and the empty text always come from `labels`.

## The parts alone

- `FeedbackViewSwitch` takes `access`, `view`, `basePath` and `labels`.
- `FeedbackSenderChip` (`custom/feedback-sender-chip`) takes `text`, `clearLabel` and `clearHref`. It works in a server
  component.
- `feedbackListGridConfig(options)` returns the `config` for a `MasterDataGrid`, for an app with its own wrapper around
  the grid. Call it in client code only. Give the grid `key={view}`, because a grid keeps the columns it started with.
  It cannot read a resources provider, so pass the grid's texts as `gridResources`.
