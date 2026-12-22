# DayStrip

`DayStrip` from `@ayasofyazilim-clomerce/ui/custom/day-strip` shows one day as a row of equal time blocks (15, 30 or
60 minutes) and lets people paint them: pick a kind in the legend, then drag across the blocks. The keyboard does the
same. `DayPeriodsDialog` (`custom/day-periods-dialog`) is the typed way: rows of start, end and kind.

The strip is props-only. It never fetches, never saves and never knows what a kind means: your page passes the kinds,
the periods and the callbacks, and keeps the rules (limits per kind, totals, findings) to itself.

## When to use

- A day split into time blocks where each block has one of a few kinds: shifts, a work plan, availability, a log of
  what happened.
- Several days or people under one hour ruler, each with a summary beside it.
- Not for a calendar of days (use `custom/month-calendar`), nor for events that overlap or carry titles (use a
  calendar's day view).

## Parts

| Export | Module | What |
| --- | --- | --- |
| `DayStrip` | `custom/day-strip` | One day: blocks, drag and keyboard painting, a changed marker, a summary, a note. |
| `DayStripLegend` | `custom/day-strip` | The kinds as a radio group. The picked kind is the brush. |
| `DayStripHours` | `custom/day-strip` | The hour labels, to put once above several strips. |
| `DayPeriodsDialog` | `custom/day-periods-dialog` | The typed way: start, end and kind per row, with checks. |
| `parseTime`, `formatTime`, `periodsToBlocks`, `blocksToPeriods`, `mergePeriods`, `paintPeriods`, `minutesPerKind`, `validatePeriodRows` … | `lib/day-periods` | Pure helpers, server-safe. |

## The value

A day is a list of periods: `{ start, end, kind }` with minutes since 00:00 and `end` up to 1440 (midnight). It is
sorted and does not overlap, and a gap means the empty kind. Periods of the empty kind are never returned. Periods
that do overlap on the way in are resolved, and the order of the list decides: a later period wins where they meet,
and a later period of the empty kind clears what is before it. The strip and the dialog show the resolved day, and
the next paint returns the whole resolved day, not just the painted range. The
strip gives you this shape in `onValueChange`; the helpers in `lib/day-periods` turn it into blocks and back, merge
neighbours of one kind, total the minutes per kind and read and write `HH:mm` (`24:00` ends the day).

Painting works on minutes, so a period that does not sit on the block size keeps its own edges outside the painted
blocks. A block that a period covers only in part shows the kind that covers most of it.

## Minimal example

The brush lives in your state, so several strips can share it.

```tsx
"use client";

import { useState } from "react";
import {
  DayStrip,
  DayStripHours,
  DayStripLegend,
  type DayStripKind,
} from "@ayasofyazilim-clomerce/ui/custom/day-strip";
import type { DayPeriod } from "@ayasofyazilim-clomerce/ui/lib/day-periods";

const kinds: DayStripKind[] = [
  { id: "focus", label: "Focus" },
  { id: "meeting", label: "Meeting" },
  { id: "travel", label: "Travel", tone: "warning" },
  { id: "free", label: "Free", empty: true },
];

export function Plan({ people }: { people: { id: string; name: string; periods: DayPeriod[] }[] }) {
  const [brush, setBrush] = useState<string | null>(null);
  const [days, setDays] = useState(() => Object.fromEntries(people.map((p) => [p.id, p.periods])));

  return (
    <div className="space-y-2">
      <DayStripLegend kinds={kinds} value={brush} onValueChange={setBrush} />
      <div className="overflow-x-auto">
        <DayStripHours trailing={<div className="w-16" />} />
        {people.map((person) => (
          <DayStrip
            key={person.id}
            kinds={kinds}
            label={person.name}
            brush={brush}
            value={days[person.id] ?? []}
            onValueChange={(next) => setDays((all) => ({ ...all, [person.id]: next }))}
            summary={({ totals }) => (
              <span className="block w-16">{(totals.focus ?? 0) / 60} h</span>
            )}
          />
        ))}
      </div>
    </div>
  );
}
```

With the typed dialog (extra content goes in `children`, the owner saves):

```tsx
<DayPeriodsDialog
  open={open}
  onOpenChange={setOpen}
  value={days[id] ?? []}
  kinds={kinds}
  blockMinutes={30}
  onApply={(periods) => setDays((all) => ({ ...all, [id]: periods }))}
>
  <Textarea aria-label="Comment" />
</DayPeriodsDialog>
```

## DayStrip props

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `kinds` | `DayStripKind[]` | (required) | `{ id, label, tone?, empty? }`. One kind has `empty: true`: what an unpainted block is. Without one, a neutral kind is added. A kind without a `tone` takes the next of a built-in set. |
| `value` | `DayPeriod[]` | (required) | Controlled. |
| `onValueChange` | `(periods) => void` | | Once per gesture, and only when the periods changed: a drag calls it on release, a key press on the key. Escape or `pointercancel` during a drag discards it. |
| `label` | `string` | (required) | The accessible name of the strip, such as whose day it is. |
| `blockMinutes` | `15 \| 30 \| 60` | `30` | |
| `brush` | `string \| null` | | The kind a drag or a key paints. Without one nothing paints. The empty kind erases. |
| `readOnly` | `boolean` | `false` | Locked: blocks stay focusable and announced, nothing paints. |
| `disabled` | `boolean` | `false` | Dimmed and not focusable. |
| `changed` | `boolean` | `false` | A marker beside the strip (text in `labels.changed`). `data-changed` is set on the root too. |
| `note` | `ReactNode` | | A line under the strip. |
| `summary` | `ReactNode \| (info) => ReactNode` | | Beside the strip. The function gets `{ periods, totals, emptyKind }`; `totals` are minutes per kind id, gaps under the empty kind. |
| `showHours` | `boolean` | `false` | Draws `DayStripHours` above this strip. For one strip; several share one `DayStripHours`. |
| `hourLabel` | `(hour: number) => string` | `00` to `23` | The text of an hour label with `showHours`, for a 12-hour clock say. |
| `labels` | `DayStripLabels` | English | `block`, `painted` (both get `start`/`end` as `HH:mm` and `startMinutes`/`endMinutes`, so an app can write 12-hour times), `noBrush`, `readOnly`, `changed`, `emptyKind`, `brush`. |

`DayStripLegend` takes `kinds`, `value` (the brush id or `null`), `onValueChange`, `disabled`, `labels` and
`className`. `DayStripHours` takes `blockMinutes` (so its width matches the strips), `step` (a label every n hours), `hourLabel` (the text of an hour, default `00` to `23`) and `trailing`.

**Alignment.** A strip shares its row with a small slot for the changed marker (always there, so a strip does not
shift when it changes) and its `summary`. The ruler has to leave the same room: give `summary` a fixed width and
pass an empty element of that width as `trailing`, as in the example. With a label column to the left, put the ruler
and the strips in one grid so they share its columns.

A drag is painted on the value as it is when the pointer is released, so a value that arrives during a drag is kept; it ends if the brush, the block size or the strip's editable state changes. Kinds without a `tone` take six tones that stay apart in light and dark (none is the `destructive` token, so an ordinary kind does not look like an error; the nearest a default comes to it is the sixth, an orange, in light, and the third, an amber, in dark). The first two kinds stay apart for every kind of colour vision and the first three or four mostly do; from the fifth kind on two defaults can look alike with red-green colour blindness, so give explicit tones when five or more kinds must be told apart (or `destructive` for a kind that should look like an error). Tones are theme tokens, so light and dark work: `primary`, `success`, `warning`, `info`, `destructive`, `muted` and
`chart-1` to `chart-5`.

## Keyboard

The strip is one tab stop (a roving tabindex) inside a labelled group, a grid of one row. Each block is announced with
its time range and kind ("06:00 to 06:30, Focus"), and what a key painted is announced in a polite live region.

| Key | Does |
| --- | --- |
| Left / Right | Move one block. |
| Home / End | First / last block. |
| Page Up / Page Down | One hour back / forward. |
| Shift + any of those | Extend a range from where you started (`aria-selected`). |
| Space / Enter | Paint the range, or the block, with the brush. |
| Delete / Backspace | Clear the range, or the block, to the empty kind. |
| Escape | Collapse the range (a pointer press on the strip does too). With no range it is left to the page, so a dialog around the strip still closes. During a drag it cancels the drag. |

## Pointer and touch

One handler on the track works out the block from the pointer's position, so mouse, touch and pen all paint, and a
fast drag does not skip blocks. Only the primary pointer and the main mouse button paint. The strip sets
`touch-action: pan-y` while it can paint: a horizontal drag paints and a vertical swipe scrolls the page.

**Narrow screens.** 48 blocks across 375 px is about 7 px a block. The strip therefore has a minimum width of 10 px a
block, 24 px where the pointer is coarse (`--day-strip-block` on the strip), and it expects a horizontal scroller around
it (`overflow-x-auto`, as in the example). Put the ruler (`DayStripHours`) in the same scroller so the labels line up.
Horizontal swipes on the strip paint, so scroll from the ruler or from a label beside the strip. With 60-minute blocks
(24 blocks) a strip needs about half the width. On a touch screen, the typed dialog is the precise way to set a time.
Sticky hour labels are not built in: a sticky element inside a horizontal scroller does not stay put when the page
scrolls.

## DayPeriodsDialog props

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `open`, `onOpenChange` | | (required) | Controlled. The rows start from `value` each time it opens. |
| `value` | `DayPeriod[]` | (required) | |
| `onApply` | `(periods) => void` | (required) | Checked periods, sorted and joined. The dialog then closes; saving is yours. |
| `kinds` | `DayStripKind[]` | (required) | The empty kind is not offered: gaps mean it. |
| `blockMinutes` | `15 \| 30 \| 60` | `30` | Times must sit on it. |
| `children` | `ReactNode` | | Under the rows, before the buttons: a comment field, say. |
| `returnFocusTo` | `() => HTMLElement \| null \| undefined` | | Where focus goes when the dialog closes. Default: what had focus when it opened. A dialog opened from a menu item needs it, because the menu has closed by then: return the menu's button. If that element is removed, disabled or cannot take focus, focus goes back to the opener; if the opener is gone too (a menu item), it ends on the page body. Focus that lands inside the element (a wrapper that passes it to a child, an open shadow root) counts as success. |
| `labels` | `DayPeriodsDialogLabels` | English | Title, description, field names, buttons, `close`, `row` (a row's group name), `startPlaceholder`, `endPlaceholder` and `errors` per code. The rows start from the resolved day (overlaps resolved, as the strip shows it); a kind the list does not know shows its id and is reported on Apply. |

Times are typed as text (`6:00`, `0600` and `06:00` all work; `24:00` ends the day). Apply checks every row and shows
the mistake under the field, with `aria-invalid` and `aria-describedby`: a time that is not a time (`invalid-time`), one
off the block size (`off-grid`), an end that is not after the start (`not-after-start`), an overlap (`overlap`) and a
missing kind (`missing-kind`). Focus goes to the first wrong field. Periods that touch are fine, and no rows at all
means an empty day. Apply checks every row, so a row that is off the block size (kept from `value`) must be fixed or removed before anything can be applied.

## Helpers (`lib/day-periods`)

| Function | Does |
| --- | --- |
| `parseTime(text, { allowMidnight })` / `formatTime(minutes)` | `HH:mm` and minutes since 00:00. |
| `periodsToBlocks(periods, blockMinutes, emptyKind)` / `blocksToPeriods(blocks, …)` | One kind per block, and back. |
| `mergePeriods(periods, emptyKind?)` | Sort, resolve overlaps (a later period wins; one of the empty kind clears what is before it and is dropped), join neighbours of one kind. |
| `paintPeriods(periods, start, end, kind, emptyKind?)` | Put a kind on a range of minutes. |
| `minutesPerKind(periods, emptyKind?)` | Totals; gaps counted under `emptyKind` when given. |
| `isOnGrid(periods, blockMinutes)` | Whether every time sits on the block size. |
| `validatePeriodRows(rows, options)` / `periodsToRows(periods)` | What the dialog uses. |

## Not in this component

Rules and findings about a day, saving, pre-filling a day, a calendar of days and a month grid. Pass the result of your
own rules in `summary` and `note`.
