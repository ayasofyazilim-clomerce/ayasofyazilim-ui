# MonthCalendar

`MonthCalendar` from `@ayasofyazilim-clomerce/ui/custom/month-calendar` shows dated items in the day cells of a month
grid. Each item is a small chip that can link to its record. A crowded day shows the first few chips and "+N more",
which opens the day's full list.

## When to use

- Deadlines, due dates, expiries, appointments for a whole day: anything that is a marker on a day, not a time slot.
- Next to a list or an agenda of the same items, as the month view.
- Not for picking a date: use `components/calendar` or `custom/date-picker`. Not for hours in a day: it has no time grid.

## Minimal example

The month lives in the URL, so a link reproduces the view. Items come from the page.

```tsx
"use client";

import { format, parseISO } from "date-fns";
import { useRouter, useSearchParams } from "next/navigation";
import {
  MonthCalendar,
  type MonthCalendarItem,
} from "@ayasofyazilim-clomerce/ui/custom/month-calendar";

type Deadline = { id: string; dueDate: string; title: string; owner: string; overdue: boolean };

export function DeadlineMonth({ deadlines }: { deadlines: Deadline[] }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const month = parseISO(searchParams.get("month") ?? format(new Date(), "yyyy-MM-01"));

  const items: MonthCalendarItem[] = deadlines.map((deadline) => ({
    id: deadline.id,
    date: deadline.dueDate, // "2026-12-03": the same day in every time zone
    label: deadline.title,
    description: deadline.owner,
    href: `/deadlines/${deadline.id}`,
    tone: deadline.overdue ? "destructive" : "warning",
  }));

  return (
    <MonthCalendar
      items={items}
      month={month}
      onMonthChange={(next) => {
        const params = new URLSearchParams(searchParams);
        params.set("month", format(next, "yyyy-MM-dd"));
        router.replace(`?${params}`);
      }}
    />
  );
}
```

With your own texts and a date-fns locale:

```tsx
import { tr } from "date-fns/locale";

<MonthCalendar
  items={items}
  locale={tr}
  labels={{
    today: "Bugün",
    previousMonth: "Önceki ay",
    nextMonth: "Sonraki ay",
    more: (count) => `+${count} daha`,
    items: (count) => `${count} kayıt`,
  }}
/>;
```

## Props

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `items` | `MonthCalendarItem[]` | (required) | Shown on their days in the order given; sort them first. An item whose `date` is not a date is skipped. |
| `month` | `Date` | | The month shown (any day in it). Controlled: pair it with `onMonthChange`. |
| `defaultMonth` | `Date` | `today`'s month | The first month when `month` is not set. |
| `onMonthChange` | `(month: Date) => void` | | Called with the first day of the month the user moves to. |
| `maxItemsPerDay` | `number` | `3` | Chips shown in a day before "+N more". |
| `locale` | date-fns `Locale` | English | Month name, weekday names, the day list's date and the week start. |
| `weekStartsOn` | `0`–`6` | the locale's | `0` is Sunday. |
| `today` | `Date` | the browser's, after mount | The day marked as today. |
| `hideNavigation` | `boolean` | `false` | Hides the month name, Today and the arrows, for a page that has its own. |
| `showOutsideDays` | `boolean` | `true` | Shows the other months' days of the first and last week, with their items. |
| `onItemClick` | `(item) => void` | | Called on a click on an item. A link still opens; an item without `href` becomes a button. |
| `labels` | `MonthCalendarLabels` | English | `previousMonth`, `nextMonth`, `today`, `more(count)`, `items(count)`. |
| `className` | `string` | | On the root. |

`MonthCalendarItem`:

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `string` | Unique in the list. |
| `date` | `string \| Date` | A `yyyy-MM-dd` string is a calendar day: it lands on that day in every time zone. A `Date`, or a string with a time, shows on its local day. |
| `label` | `string` | The chip's text. |
| `description` | `string` | A second line in the day list and the chip's tooltip. |
| `href` | `string` | Opens with `next/link`. Without it the item is plain text (or a button with `onItemClick`). |
| `tone` | `"default" \| "destructive" \| "warning" \| "info" \| "success" \| "muted"` | The tint and the bar on the left of the chip, from the theme tokens. The text stays the foreground colour, so every tone is readable at chip size. |

## Narrow screens

The root is a container (`@container/month-calendar`). Below 36rem (576 px) of its own width, a day shows only its
count, as a button that opens the day's list. The chips need at least about 80 px per column to be readable.

## Server rendering

Month names, weekday names and day numbers come from date-fns, so the server and the browser render the same text.
Today depends on the clock and the time zone, so without a `today` prop no day is marked until the component has
mounted. Then today's cell gets `data-today` and `aria-current="date"`; its label is the date alone, in the locale. Without `month` or `defaultMonth`, the first month is read from the clock too: a server-rendered page should
pass `month`, for example from the URL as in the example.

## Common mistakes

- Passing `new Date("2026-12-03")` as an item's date. That is midnight UTC, the evening of the 2nd behind UTC. Pass the
  string `"2026-12-03"` instead.
- Expecting the order to follow the date or the tone. Items keep the order of `items`; sort them before passing them.
- Putting the calendar in a narrow column and expecting chips. Under 36rem of width it shows counts.
- Letting the tone carry the meaning alone. Some tones' bars are faint on some themes, and colour is lost on screen
  readers: say the state in the `label` or `description` too ("Overdue", "Due in 12 days").
