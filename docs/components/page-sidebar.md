# PageSidebar

A page's own section menu, nested in [AppShell](app-shell.md)'s content area: a record's tabs (Details, Lines, Permissions), or a settings page's groups. Import it from `@ayasofyazilim-clomerce/ui/custom/app-shell/page-sidebar`; it is a client component.

What it takes care of:

- **One `main` landmark.** The shell's content area is the page's `main`. PageSidebar's inset and content area are `<div>`s, also when one PageSidebar is nested in another.
- **One scroller.** Only the content area scrolls. The inset clips (`min-w-0 overflow-clip`) and stays the positioning frame, so a floating trigger stays put while the content scrolls, and an absolute child (a form control's hidden native input) can't make the inset scroll as well.
- **The active item.** A link item is active when its `href` is the best match for the path, by whole segments (`matchActiveHref`), so the parent item stays active on a sub-page. `isActive` overrides that.
- **Phones.** Below the mobile breakpoint the sidebar is a sheet that closes when an item is chosen. With `collapsible="none"` it stays a plain panel instead.
- **A collapse button.** With `collapsible="icon"` the sidebar has a button at the bottom, from the `md` breakpoint up. It stays in the icon rail, so a collapsed sidebar opens again from where it is. The rail's invisible edge strip still works for a pointer. By default the button is there when the sidebar is an item menu and every item has an `icon`: an icon rail of `content`, or of items without icons, would show nothing. `toggle={true}` adds it anyway, `toggle={false}` leaves it out. With `collapsible="offcanvas"` the sidebar slides away with its button, so put a `SidebarTrigger` with the sidebar's `name` in the page instead.
- **Collapsed stays collapsed.** A page that keeps its section in state re-renders PageSidebar on every choice; a sidebar the user collapsed stays collapsed.

## Props

| Prop | Type | Default | What |
|---|---|---|---|
| `name` | `string` | required | The sidebar's name in its own provider. A `SidebarTrigger` in the children takes the same name. |
| `items` | `PageSidebarItem[]` | `[]` | The menu, already filtered by the app. |
| `content` | `ReactNode` | | Shown instead of the menu, e.g. a settings panel. |
| `header`, `footer` | `ReactNode` | | Above and below the menu. |
| `side` | `"left" \| "right"` | `"left"` | |
| `collapsible` | `"icon" \| "offcanvas" \| "none"` | `"icon"` | `icon` keeps an icon rail; `offcanvas` slides the sidebar away. |
| `toggle` | `boolean` | | The collapse button at the bottom of the sidebar (from `md` up), only with `collapsible="icon"`. Left out, it shows for an item menu whose items all have an `icon`. |
| `defaultOpen` | `boolean` | `true` | |
| `labels` | `PageSidebarLabels` | English | `mobileTitle` ("Sections") and `mobileDescription` ("Page sections") name the phone sheet for screen readers; `toggleSidebar` ("Toggle sections") names the collapse button and the rail. |
| `classNames` | `{ root?, sidebar?, inset?, content? }` | | Classes for the provider, the sidebar, the inset and the scrolling content area. |
| `style` | `CSSProperties` | | On the provider, e.g. `{ "--sidebar-width": "22rem" }`. |
| `children` | `ReactNode` | required | The page. |

`PageSidebarItem`:

| Field | Type | What |
|---|---|---|
| `id` | `string` | The React key. |
| `label` | `string` | The text, and the tooltip in the icon rail. |
| `icon` | `ReactNode` | Decorative, at 16px inside an `aria-hidden` wrapper. |
| `href` | `string` | Makes the item a link. |
| `onSelect` | `() => void` | Called when an item without `href` (a button) is chosen. |
| `isActive` | `boolean` | Overrides the path match. |
| `dataAttributes` | `Record<\`data-${string}\`, string>` | Put on the link or button, e.g. `{ "data-testid": "lines" }`. |

An active link gets `aria-current="page"`, an active button `aria-current="true"`.

## Inside AppShell

```tsx
import { ListIcon, SquarePenIcon } from "lucide-react";
import { PageSidebar } from "@ayasofyazilim-clomerce/ui/custom/app-shell/page-sidebar";

export default async function OrderLayout({ params, children }) {
  const { id } = await params;
  return (
    <PageSidebar
      name="order"
      items={[
        { id: "details", label: "Details", href: `/orders/${id}`, icon: <SquarePenIcon /> },
        { id: "lines", label: "Lines", href: `/orders/${id}/lines`, icon: <ListIcon /> },
      ]}
      labels={{ mobileTitle: "Sections", mobileDescription: "Order sections", toggleSidebar: "Toggle sections" }}
    >
      {children}
    </PageSidebar>
  );
}
```

A Server Component layout can pass icon elements; PageSidebar renders them as they are.

## A floating trigger

The inset is the positioning frame and the content area is not, so an absolute trigger in the children stays pinned to the inset while the content scrolls:

```tsx
import { SidebarTrigger } from "@ayasofyazilim-clomerce/ui/components/sidebar";

<PageSidebar name="settings" side="right" collapsible="offcanvas" items={groups}>
  <SidebarTrigger name="settings" className="absolute top-2 right-2" />
  <SettingsForm />
</PageSidebar>
```

## A section kept in state

When the sections are not pages, give each item `onSelect` and `isActive`:

```tsx
const [section, setSection] = React.useState("general");

<PageSidebar
  name="permissions"
  side="right"
  collapsible="offcanvas"
  items={groups.map((group) => ({
    id: group.name,
    label: group.label,
    isActive: section === group.name,
    onSelect: () => setSection(group.name),
  }))}
>
  <PermissionGroup name={section} />
</PageSidebar>
```

## Removing the content padding

The content area has `p-2`. To let one child reach the edges, add a class to `classNames.content`, e.g. `has-[>.no-padding]:p-0`, and give that child the `no-padding` class.

## The icon helper

`@ayasofyazilim-clomerce/ui/custom/app-shell/item-icon` exports the two helpers AppShell and PageSidebar use for item icons, for an app that builds its own menu rows from the sidebar primitives:

- `ItemIcon({ icon })` renders `icon` at 16px inside an `aria-hidden` wrapper, and nothing when `icon` is empty.
- `hasContent(node)` is `true` for anything React would render: not `undefined`, `null` or `false`.

## Common mistakes

- **A `relative` on the content area** (through `classNames.content`). Absolute children then position against the scrolling area and scroll away with it, and the inset is no longer their frame.
- **A `<main>` in the children.** The shell already has the page's one `main`; use a `<div>` or a `<section>`.
- **Filtering items inside the component.** PageSidebar knows no permissions. Filter the items before passing them, on the server or in a small adapter.
- **A `SidebarTrigger` with another name.** A trigger toggles the sidebar whose `name` it gets; give it the PageSidebar's `name`.
