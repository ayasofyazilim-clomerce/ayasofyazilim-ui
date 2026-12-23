# TabLayout

A row (or column) of link tabs above the page they lead to.

```tsx
import { TabLayout } from "@ayasofyazilim-clomerce/ui/custom/tab-layout";

<Suspense>
  <TabLayout
    tabList={[
      { label: "Overview", href: "/item/overview" },
      { label: "Files", href: "/item/files", badge: <Badge>2</Badge> },
      { label: "History", href: "/item/history", disabled: true },
    ]}
  >
    {children}
  </TabLayout>
</Suspense>;
```

| Prop          | What                                                                                        |
| ------------- | ------------------------------------------------------------------------------------------- |
| `tabList`     | `label`, `href`, and optionally `icon` (shown below `md`), `badge`, `disabled` and `testId` |
| `children`    | the page of the active tab                                                                  |
| `orientation` | `"horizontal"` (default) or `"vertical"`                                                    |
| `variant`     | `"default"` or `"simple"`                                                                   |
| `classNames`  | per orientation: `tabs`, `tabList`, `tabTrigger`, `tabContent`                              |

It reads the URL with `useSearchParams`, so Next.js needs a `Suspense` boundary above it on a prerendered page.

## A stable anchor for a tab

A tab's label can change (a badge count joins it) or appear elsewhere on the page. `testId` gives page notes ("Show on
page") and tests something that stays:

```tsx
{ label: "Files", href: "/item/files", badge: <Badge>2</Badge>, testId: "item-tab-files" }
```

It is written as `data-testid` on the `role="tab"` element, so the whole tab is the anchor, also when the tab is
disabled. There is no default: a tab without `testId` has no `data-testid`.

- Keep it stable: the same in every release and language, with no counts and no names that change.
- Keep it unique on the page: with the same id on two elements, neither can be told from the other.

With a unique `testId`, pointing at the text, icon or badge of a tab makes the page note about the whole tab, so the note
finds the tab again after its label or badge has changed. Without one, the note is about the part that was pointed at,
which is often not found again.

A note can still be made on the badge alone: click it, then press Child three times. Such a note is usually not found
again, even when nothing has changed. More in [Select on page](feedback-select-tool.md#whole-controls).

## The active tab

It is the tab whose `href` is the path plus the query string, else the path, else the closest parent of the path, else
the first tab.

## A row wider than its container

A horizontal row scrolls, and keeps the active tab in view:

- on mount, and when the active tab or the tabs' links change (a new label or badge alone is not a change of tabs);
- when a size changes: the row is shown, resized or rotated, a font loads, a badge grows.

The row is moved at once, without animation. It moves only as far as needed, leaves room for the next tab, and never
scrolls the page or another ancestor. A tab already fully visible stays where it is.

Once the person has scrolled the row, a size change no longer moves it; the next change of tab does. That is any scroll
that moves the row by more than a pixel and that neither the component nor a change of size caused: wheel, touch,
scrollbar, arrow keys, or Tab bringing a tab into view. A press or a swipe that leaves the row where it was does not
count.

A tab reached with the Tab key is brought into view. Focus that comes back with the window leaves the row alone.

A server-rendered row is scrolled when React hydrates it, so before that it shows its first tabs.

A vertical list is not scrolled.
