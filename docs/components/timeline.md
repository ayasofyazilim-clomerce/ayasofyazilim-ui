# Timeline

`Timeline` from `@ayasofyazilim-clomerce/ui/custom/timeline` lays items out on a line, vertical (the default) or
horizontal. It is made of parts you compose: `Timeline`, `TimelineItem`, `TimelineIndicator`, `TimelineSeparator`,
`TimelineHeader`, `TimelineTitle`, `TimelineDate`, `TimelineContent`, and `TimelineGroup` with `TimelineGroupTitle` for
runs of items under a heading.

## When to use

- Steps of a process, where the items up to the active step are completed (`value`, `step`).
- A feed of dated events, such as a change log or an activity history: no steps, a coloured indicator per kind of event,
  and a heading per day.
- Not for a calendar or a schedule; use `MonthCalendar` for those.

## Steps

```tsx
import {
  Timeline,
  TimelineIndicator,
  TimelineItem,
  TimelineSeparator,
  TimelineTitle,
} from "@ayasofyazilim-clomerce/ui/custom/timeline";

<Timeline value={2}>
  {steps.map((s, i) => (
    <TimelineItem key={s.id} step={i + 1}>
      <TimelineIndicator />
      <TimelineSeparator />
      <TimelineTitle>{s.title}</TimelineTitle>
    </TimelineItem>
  ))}
</Timeline>;
```

An item's separator turns primary once the item right after it is completed, so the steps need not be consecutive
(`1, 3, 5`). The `Timeline` reads that from the page when it mounts and whenever its items move, come, go or complete,
and marks the item with `data-next-completed`; on a server-rendered page that colour appears when the page hydrates.
Items outside the timeline's element (rendered in a portal, or moved out by hand) and items given another `data-slot`
are not marked; an item moved out keeps the mark it had. To give that separator another colour, use
the same attribute on the item: `className="data-next-completed:**:data-[slot=timeline-separator]:bg-success"`.

## A feed with tones and groups

```tsx
import { Badge } from "@ayasofyazilim-clomerce/ui/components/badge";
import { Sparkles } from "lucide-react";
import {
  Timeline,
  TimelineContent,
  TimelineGroup,
  TimelineGroupTitle,
  TimelineIndicator,
  TimelineItem,
  TimelineSeparator,
  TimelineTitle,
} from "@ayasofyazilim-clomerce/ui/custom/timeline";

<TimelineGroup>
  <TimelineGroupTitle dateTime="2026-03-01">1 March 2026</TimelineGroupTitle>
  <Timeline indicatorSize="lg">
    <TimelineItem>
      <TimelineIndicator tone="success">
        <Sparkles />
      </TimelineIndicator>
      <TimelineSeparator />
      <Badge variant="success">New</Badge>
      <TimelineTitle>Export the list as a spreadsheet</TimelineTitle>
      <TimelineContent>Pick the columns, then download.</TimelineContent>
    </TimelineItem>
  </Timeline>
</TimelineGroup>;
```

## Props

| Part | Prop | Type | Default | Notes |
| --- | --- | --- | --- | --- |
| `Timeline` | `value`, `defaultValue`, `onValueChange` | `number` | `defaultValue = 1` | The active step. |
| `Timeline` | `orientation` | `"vertical" \| "horizontal"` | `"vertical"` | |
| `Timeline` | `indicatorSize` | `"sm" \| "lg"` | `"sm"` | `sm`: a 16px ring. `lg`: a 24px circle with room for a 14px icon. Items, indicators and separators all follow it. |
| `Timeline` | `ref` | `Ref<HTMLDivElement>` | none | The timeline's element. |
| `TimelineItem` | `step` | `number` | none | Completed once the active step reaches it. Leave it out for a feed with no steps. |
| `TimelineIndicator` | `tone` | `"primary" \| "success" \| "info" \| "warning" \| "destructive" \| "muted"` | none | Fills the indicator with that theme colour and its `-foreground` for the icon, whatever the step. Without it, a ring that turns solid when the item is completed. |
| `TimelineIndicator` | `children` | `ReactNode` | none | An icon (an `svg` is sized for you). |
| `TimelineGroup` | | `section` attributes | | A run of items under one heading. |
| `TimelineGroupTitle` | `dateTime` | `string` | none | Wraps the heading's text in `<time dateTime>`. Ignored with `asChild`. |
| `TimelineGroupTitle` | `asChild` | `boolean` | `false` | Render your own element (another heading level) instead of `h2`. |

Colours: every tone uses the theme's tokens (`--success`, `--info`, `--warning` …), so light and dark both follow the
theme. The icon sits on a solid fill in the token's `-foreground` colour, which keeps it readable on the lighter tones.

Accessibility: the indicator is `aria-hidden`. A tone is colour only, so say what it means in the item's text as well,
for example with a `Badge` that reads "New". `TimelineGroupTitle` is an `h2` by default; pick the level that fits the
page with `asChild`.

## Common mistakes

- Giving a feed `step` numbers. Every item up to the active step is drawn as completed; a feed has no steps.
- Mixing `sm` and `lg` in one line. The size is set once, on `Timeline`, so the separators line up.
- Relying on the tone alone to say what kind of item it is.
