# StatusBoard

`StatusBoard` from `@ayasofyazilim-clomerce/ui/custom/status-board` shows records grouped by status: one column per
status, side by side, with cards that open their record. It is made of parts you compose: `StatusBoard`,
`StatusBoardColumn`, `StatusBoardCards`, `StatusBoardCard`, `StatusBoardEmpty`, `StatusBoardMore`, and
`StatusBoardColumnLoading` for a column whose cards are still loading.

## When to use

- A list that people also want to see by status, such as tasks, tickets or requests, next to its table view.
- Each column loads on its own: its first page of cards, its total count and "Show more".
- Not for moving records between statuses: there is no drag and drop. A status changes on the record, where the app
  can ask for what that step needs (a note, a date, a confirmation).

## Example

```tsx
import {
  StatusBoard,
  StatusBoardCard,
  StatusBoardCards,
  StatusBoardColumn,
  StatusBoardEmpty,
  StatusBoardMore,
} from "@ayasofyazilim-clomerce/ui/custom/status-board";

<StatusBoard aria-label="Tasks by status">
  {columns.map((column) => (
    <StatusBoardColumn
      key={column.status}
      title={column.title}
      count={column.totalCount}
      tone={column.tone}
    >
      {column.items.length ? (
        <StatusBoardCards>
          {column.items.map((task) => (
            <StatusBoardCard key={task.id} href={`/tasks/${task.id}`}>
              <p className="font-medium">{task.title}</p>
              <p className="text-muted-foreground">{task.owner}</p>
            </StatusBoardCard>
          ))}
        </StatusBoardCards>
      ) : (
        <StatusBoardEmpty>No tasks</StatusBoardEmpty>
      )}
      {column.items.length < column.totalCount ? (
        <StatusBoardMore href={column.moreHref}>Show more</StatusBoardMore>
      ) : null}
    </StatusBoardColumn>
  ))}
</StatusBoard>;
```

## Each column on its own

On a server page, give each column its own `Suspense` boundary, so a slow column doesn't hold the others back:

```tsx
<StatusBoard aria-label="Tasks by status">
  {statuses.map((status) => (
    <Suspense
      key={status.value}
      fallback={<StatusBoardColumnLoading title={status.title} tone={status.tone} />}
    >
      <TaskColumn status={status} />
    </Suspense>
  ))}
</StatusBoard>
```

`TaskColumn` is your server component: it fetches one page of the status and renders a `StatusBoardColumn`.

## Show more

`StatusBoardMore` is a link with `href`, for example the same page with a larger page size for that column. Without
`href` it is a button: pass `onClick`, and `loading` while the next cards load. A loading button is disabled and shows
a spinner, even when it has an `href`.

## Parts

| Part | Renders | Props |
| --- | --- | --- |
| `StatusBoard` | the columns, sharing the width and scrolling sideways below 16rem a column | `div` props; name it with `aria-label` |
| `StatusBoardColumn` | a `section` named by its title, with a heading and the count | `title`, `count`, `tone`, `headingLevel` (2–6, default 3), `countLabel` |
| `StatusBoardCards` | the cards as a list | `ul` props |
| `StatusBoardCard` | one card in a list item; the whole card is the link | `href`, `asChild` (your own element, such as a button that opens a drawer) |
| `StatusBoardEmpty` | the text of a column with no records | children (default "Nothing here") |
| `StatusBoardMore` | "Show more" as a link or a button | `href`, `onClick`, `loading`, children (default "Show more"), `loadingLabel` (default "Loading") |
| `StatusBoardColumnLoading` | a column's title with placeholder cards, marked busy | `title`, `tone`, `headingLevel`, `cards` (default 3), `loadingLabel` (default "Loading") |

## Tones

`tone` colours the dot before a column's title with a theme token: `default` (primary), `info`, `success`, `warning`,
`destructive` or `muted`. The dot is hidden from screen readers, so the title must say what the status is.

## Texts

Every text has an English default and a prop to replace it: `countLabel` (the count for screen readers, a string
such as "12 open tasks"; default "1 item" / "N items"), the children of `StatusBoardEmpty` and `StatusBoardMore`, and `loadingLabel`. Name the board
itself with `aria-label`.

## Accessibility

- The board is a named `group`; each column is a `section` (a region) named by its heading.
- The count is read as its `countLabel` text; the bare number is hidden from screen readers.
- Cards are list items. A card with `href` is one link, so its content is read as the link's name: keep it short.
- A loading column is `aria-busy` and announces its `loadingLabel` once.
