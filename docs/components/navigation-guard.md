# NavigationGuard

`NavigationGuardProvider`, `useNavigationGuard` and `useGuardedNavigation` from `@ayasofyazilim-clomerce/ui/custom/navigation-guard` ask "Leave this page?" before a client navigation leaves a page with unsaved changes. While a guard is on, the browser also warns before the tab closes or reloads.

## When to use

- A page holds edits that a navigation would lose: a form, an inline-edited grid, a draft.
- Every way out should ask: the sidebar, the breadcrumb, ⌘K, the header, and the page's own links.
- Not for confirming an action (delete, revoke): use `ConfirmProvider` for that.

## Minimal example

```tsx
import Link from "next/link";
import {
  NavigationGuardProvider,
  useGuardedNavigation,
  useNavigationGuard,
} from "@ayasofyazilim-clomerce/ui/custom/navigation-guard";

// Once, around the app frame (inside the App Router).
export function Frame({ children }: { children: React.ReactNode }) {
  return (
    <NavigationGuardProvider
      labels={{
        title: "Leave this page?",
        leave: "Leave",
        stay: "Stay",
      }}
    >
      <AppShell /* … */>{children}</AppShell>
    </NavigationGuardProvider>
  );
}

// In the page.
function RanksEditor({ dirtyCount }: { dirtyCount: number }) {
  useNavigationGuard({
    when: dirtyCount > 0,
    message: `${dirtyCount} rows have unsaved changes.`,
  });
  const { onNavigate, push } = useGuardedNavigation();
  return (
    <>
      <Link href="/reports" onNavigate={onNavigate("/reports")}>
        Reports
      </Link>
      <button onClick={() => push("/archive")}>Archive</button>
    </>
  );
}
```

`AppShell` guards its own links when it is inside the provider: sidebar items and their actions, breadcrumb links, ⌘K and shortcuts. `PageSidebar` guards its item links too. `brand`, `userMenu`, `headerContent` and `headerActions` are the app's own nodes, so their links use `useGuardedNavigation()` as above.

## API

`NavigationGuardProvider`

| Prop       | Type                                                                 | Default                                                                                                     | Notes                                                    |
| ---------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `children` | `ReactNode`                                                          | required                                                                                                    |                                                          |
| `labels`   | `{ title?: string; description?: string; leave?: string; stay?: string }` | `"Leave this page?"`, `"You have unsaved changes. If you leave this page, they will be lost."`, `"Leave"`, `"Stay"` | `description` is shown when the active guard has no `message`. |

`useNavigationGuard({ when, message? })`: guards while `when` is true. `message` may change while the guard is on; the dialog shows the value it has when the dialog opens. Several guards may be on at once; the first one with a `message` gives the text. Outside a provider it does nothing.

`useGuardedNavigation()` returns:

| Field        | Type                                                                                  | Notes                                                                                                                                           |
| ------------ | ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `onNavigate` | `(href, options?) => ((event) => void) \| undefined`                                   | The handler for a `next/link` to `href`: `onNavigate={onNavigate(href)}`. `undefined` outside a provider, so the link behaves as before.        |
| `push`       | `(href, options?) => void`                                                            | `router.push(href)` after asking while guarded. Outside a provider it is `router.push`.                                                         |

`options`: `{ replace?: boolean; scroll?: boolean }`. "Leave" navigates once with `router.replace` when `replace` is set, else `router.push`.

The dialog's buttons carry `data-testid="navigation-guard-leave"` and `data-testid="navigation-guard-stay"`. Focus starts on Stay. When the dialog closes, focus goes back to the link or button that asked. For a choice made in a menu, which closes as the dialog opens, it goes to the button that opened the menu: the element whose `aria-controls` names the menu, or for a submenu the outer menu's button.

## Behaviour

- Only client navigations through a guarded link or `push` are asked about. `router.refresh()`, server actions and their revalidation, and `router.push` called directly are not affected, so a row's Save can refresh the page while other rows stay dirty.
- A Ctrl/⌘-click or a middle click opens a new tab: Next does not call `onNavigate`, and nothing is lost.
- **Back and Forward are not intercepted.** The App Router cannot cancel a history navigation.
- `beforeunload`: while any guard is on, closing, reloading or typing a new URL gets the browser's own prompt (its text can't be changed).
- Needs Next.js 15.3 or later for `Link`'s `onNavigate`; the package's peer range (`next ^16.2.10`) already guarantees it.

## Common mistakes

- **Passing `onNavigate` itself to a link.** It is a factory: `onNavigate={onNavigate(href)}`, because Next's `onNavigate` event carries no href.
- **Guarding with `router.push` inside the page.** A direct `router.push` is not guarded; use `push` from `useGuardedNavigation()`.
- **Two providers.** Guards register with the nearest provider. Put one around the app frame.
- **Expecting Back to ask.** It doesn't; keep edits recoverable (a draft) if Back must not lose them.
