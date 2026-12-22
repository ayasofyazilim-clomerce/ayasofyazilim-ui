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

| Prop          | What                                                                              |
| ------------- | --------------------------------------------------------------------------------- |
| `tabList`     | `label`, `href`, and optionally `icon` (shown below `md`), `badge` and `disabled` |
| `children`    | the page of the active tab                                                        |
| `orientation` | `"horizontal"` (default) or `"vertical"`                                          |
| `variant`     | `"default"` or `"simple"`                                                         |
| `classNames`  | per orientation: `tabs`, `tabList`, `tabTrigger`, `tabContent`                    |

It reads the URL with `useSearchParams`, so Next.js needs a `Suspense` boundary above it on a prerendered page.

## The active tab

It is the tab whose `href` is the path plus the query string, else the path, else the closest parent of the path, else
the first tab.

## A row wider than its container

A horizontal row scrolls, and keeps the active tab in view:

- on mount (without animation), and when the active tab or the tabs change (smooth, unless the person asked for reduced
  motion);
- when a size changes: the row is shown, resized or rotated, a font loads, a badge grows.

It moves only as far as needed, leaves room for the next tab, and never scrolls the page or another ancestor. A tab
already fully visible stays where it is. Once the person scrolls the row (wheel, touch or scrollbar), a size change no
longer moves it; the next change of tab does. A tab reached with the keyboard is brought into view too.

A server-rendered row is scrolled when React hydrates it, so before that it shows its first tabs.

A vertical list is not scrolled.
