# ChangeList

`ChangeList` from `@ayasofyazilim-clomerce/ui/custom/change-list` lists who changed what and when: one entry per save,
under a heading per day, with the old value of each field struck through next to the new one. It is built on the
[Timeline](timeline.md) parts and knows nothing about where its entries come from: pass them already written for the
reader, with the texts.

## When to use

- The change history of a record, in a tab or in a drawer.
- Any short feed of "who changed which fields". For a feed of dated events with no fields, use `Timeline` itself.
- Not for an audit log with filters and thousands of rows; that is a table.

## Example

```tsx
import { ChangeList } from "@ayasofyazilim-clomerce/ui/custom/change-list";

<ChangeList
  aria-label="Changes"
  days={[
    {
      id: "2026-12-16",
      heading: "16 Dec 2026",
      dateTime: "2026-12-16",
      entries: [
        {
          id: "a",
          who: "sam",
          action: "changed 2 fields",
          time: "14:12",
          dateTime: "2026-12-16T14:12:00Z",
          fields: [
            { label: "Status", from: "Draft", to: "Approved" },
            { label: "Reviewer note", from: null, to: "Checked twice" },
          ],
        },
        {
          id: "b",
          who: "sam",
          action: "added a file",
          time: "09:31",
          detail: "plan.pdf · PDF · 1.2 MB",
        },
      ],
    },
    {
      id: "2026-11-14",
      heading: "14 Nov 2026",
      dateTime: "2026-11-14",
      entries: [
        {
          id: "c",
          who: "System",
          action: "created the record",
          time: "10:57",
          summary: "with 2 fields filled",
          firstValues: [
            { label: "Title", value: "Quarterly plan" },
            { label: "Owner", value: null },
          ],
        },
      ],
    },
  ]}
  footer={<p>3 changes · newest first</p>}
/>;
```

The props are plain data and the only client state is the fold toggle, so the list can be rendered from a server page.

## Props

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `days` | `ChangeListDay[]` | none | In the order to show them. A day has `id`, `heading`, optional `dateTime` (`2026-12-16`) and `entries`. |
| `texts` | `Partial<ChangeListTexts>` | English | See below. Pass only what you translate. |
| `headingLevel` | `2 \| 3 \| 4 \| 5` | `3` | The level of a day's heading. Pick the one that fits the page. |
| `footer` | `ReactNode` | none | Under the list, and under the empty text. A count and a pager go here. |
| other | `div` attributes | | `className`, `aria-label` and the rest land on the root. |

An entry (`ChangeListEntry`):

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `string` | Unique in the list. |
| `who`, `action` | `string` | Shown as "sam changed 2 fields". `who` is a name, or a word such as "System" when there is none. |
| `time`, `dateTime` | `string` | The time of day as the reader should see it, and a machine-readable time for the `time` element. |
| `tone` | `TimelineTone` | The indicator's colour. Say what it means in `action` too: the indicator is hidden from screen readers. |
| `fields` | `{ label, from, to }[]` | What changed. `from: null` is "was empty", `to: null` is "was cleared". |
| `detail` | `string` | One line under the fields, such as a file's name and size. |
| `summary` | `string` | Next to the fold toggle, such as "with 9 fields filled". |
| `firstValues` | `{ label, value }[]` | The values a new record started with. They are folded behind a toggle, with no old value. |

## Texts

Every text is optional; the defaults are English.

| Text | Default |
| --- | --- |
| `empty` | `No changes yet.` |
| `emptyValue` | `empty` |
| `showFirstValues` | `Show first values` |
| `hideFirstValues` | `Hide first values` |
| `previousValue` | `Previous value` (read out before an old value) |
| `newValue` | `New value` (read out before a new value) |

## Accessibility

- Each day is a heading with a `time` element; the days' entries are a `role="list"`.
- The old value is a `del` and the new one an `ins`, each preceded by a visually hidden label, so the change is told in
  words and not by the strike-through alone. The arrow between them is decorative.
- The fold is a button with `aria-expanded` and `aria-controls`; its region is always in the DOM and `hidden` while
  closed.

## Common mistakes

- Passing raw backend values (ids, enum names, `True`). Write them for the reader first; the list shows what it gets.
- Putting a pager inside the component's props. Page in the app and pass the pager as `footer`.
- Reusing an entry or day `id`. They are React keys.
