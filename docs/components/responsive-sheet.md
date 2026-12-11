# ResponsiveSheet

`ResponsiveSheetContent` and `useResponsiveSheetSide` from `@ayasofyazilim-clomerce/ui/custom/responsive-sheet` open a `Sheet` from the side on wide screens and from the bottom on narrow ones.

## When to use

- A details drawer next to a list: on a desktop it slides in from the right and the list stays visible; on a phone it becomes a bottom sheet.
- Use it in place of `SheetContent` inside a `Sheet`. `SheetHeader`, `SheetTitle`, `SheetDescription`, `SheetFooter` and `SheetClose` work unchanged.
- Children that need to follow the side (a footer that stacks on a phone, for example) read it with `useResponsiveSheetSide`.

## Minimal example

A record details sheet with a header, a few fields and a footer. The body scrolls between a pinned header and footer on both sides.

```tsx
"use client";

import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import {
  Sheet,
  SheetClose,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@ayasofyazilim-clomerce/ui/components/sheet";
import { ResponsiveSheetContent } from "@ayasofyazilim-clomerce/ui/custom/responsive-sheet";

type Item = { name: string; status: string; owner: string; updatedAt: string };

export function RecordDetailsSheet({
  record,
  open,
  onOpenChange,
}: {
  record: Item;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <ResponsiveSheetContent className="md:max-w-md">
        <SheetHeader>
          <SheetTitle>{record.name}</SheetTitle>
          <SheetDescription>Record details</SheetDescription>
        </SheetHeader>
        <dl className="grid min-h-0 flex-1 grid-cols-[auto_1fr] content-start gap-x-4 gap-y-2 overflow-y-auto px-4 text-sm">
          <dt className="text-muted-foreground">Status</dt>
          <dd>{record.status}</dd>
          <dt className="text-muted-foreground">Owner</dt>
          <dd>{record.owner}</dd>
          <dt className="text-muted-foreground">Updated</dt>
          <dd>{record.updatedAt}</dd>
        </dl>
        <SheetFooter>
          <Button>Edit</Button>
          <SheetClose asChild>
            <Button variant="outline">Close</Button>
          </SheetClose>
        </SheetFooter>
      </ResponsiveSheetContent>
    </Sheet>
  );
}
```

Hook, for children that adapt to the side:

```tsx
const side = useResponsiveSheetSide(); // "right" | "left" | "bottom"
<SheetFooter className={side === "bottom" ? undefined : "flex-row justify-end"}>…</SheetFooter>
```

Pass the same `breakpoint` and `wideSide` to the hook as to `ResponsiveSheetContent`, or the two can disagree.

## Props

`ResponsiveSheetContent`: all `SheetContent` props (including `closeLabel` and `className`) except `side`, plus

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `wideSide` | `"right" \| "left"` | `"right"` | The side at `breakpoint` and wider. |
| `breakpoint` | `number` | `768` | Narrower than this many pixels, the sheet opens from the bottom. `768` is the same width `useIsMobile` uses. |

Below the breakpoint the content gets `max-h-[85dvh] overflow-y-auto` on top of `SheetContent`'s bottom classes. `className` is merged last, so `max-h-[60dvh]` replaces the cap. The content carries `data-side="right" | "left" | "bottom"` for styling and tests.

`useResponsiveSheetSide(options?)`: the same `breakpoint` and `wideSide` options. Returns `"right" | "left" | "bottom"`.

## Server rendering

The server render and the first client render use `wideSide`; the width is read after mount, so there is no hydration mismatch. A sheet is closed on first paint, so nobody sees it. A sheet that is open from the first render (`defaultOpen`) on a phone shows from the side for one frame, then moves to the bottom.

## Common mistakes

- Giving the wide side a width with an unprefixed class. `className` applies to both sides, so `max-w-md` also narrows the bottom sheet. Prefix it with the breakpoint (`md:max-w-md` for the default `768`).
- Expecting the header, footer and close button to stay put when the whole sheet scrolls. With the default cap, the sheet's root scrolls and they scroll with it. Give the body `min-h-0 flex-1 overflow-y-auto`, as in the example, to keep them pinned.
- Passing `side`. It is not a prop; use `wideSide`.
