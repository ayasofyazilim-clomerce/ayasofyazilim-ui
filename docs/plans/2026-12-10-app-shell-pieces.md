# App shell pieces from core-web: implementation plan

**Status:** approved 2026-12-10, decisions in §9.

> **For agentic workers:** implement task by task. Steps use checkbox (`- [ ]`) syntax; write the failing test first.

**Goal:** on 2026-12-10 the owner decided to move pieces of core-web's app shell into this library. This plan moves
the breadcrumb trail and the record-page sidebar into the library. It replaces core-web's searchable language list with
a plain language submenu that stays in core-web's user menu (§9, D3). The user menu itself stays in core-web (§9, D2).

**Architecture:** two waves.

- **Wave 1** has no dependency on other work. It ships the breadcrumb trail as a pure function plus a small client
  provider. core-web switches to it and rewrites its language picker as a radio submenu.
- **Wave 2** waits for the in-flight `SidebarInset asChild` work. It ships `PageSidebar`, the record-page sidebar,
  rendered inside AppShell's content area with no second `<main>`.

core-web keeps everything that knows the backend: `menu.ts`, `nav.tsx`, `layout-requests.ts`, `app-frame.tsx`, and a
thin permission adapter.

**Tech stack:** React 19, Next.js 16 App Router, Tailwind CSS v4, shadcn/ui sidebar primitives, Jest + Testing Library
(library), Vitest (core-web).

---

## 1. Goal and acceptance criteria

### Library

- [ ] `@ayasofyazilim-clomerce/ui/custom/app-shell/breadcrumb-trail` is a module with no `"use client"`, so a Server
  Component can import it, like `nav-tree`. It exports `breadcrumbTrail`, `isGuidSegment` and the type
  `BreadcrumbSegmentTitle`. It knows no locale and no translation provider: the root path, the segment labels and
  "Home" all come in as arguments.
- [ ] `@ayasofyazilim-clomerce/ui/custom/app-shell/breadcrumbs` is a client module that exports `BreadcrumbsProvider`,
  `useBreadcrumbs` and `BreadcrumbTitle`. AppShell's props do not change: the app still passes `breadcrumbs` and
  `pageTitle`.
- [ ] `@ayasofyazilim-clomerce/ui/custom/app-shell/page-sidebar` exports `PageSidebar` and its types (wave 2).
  - It takes items the app has already filtered, with icons as `ReactNode`.
  - It renders no `<main>`.
  - Its inset keeps `min-w-0 overflow-clip` and the core-web#1543 comment, and stays `relative`, so it remains the
    positioning frame for floating triggers.
  - Its scrolling content area is a `<div>` without `relative`.
- [ ] The new code reuses `matchActiveHref` and `walkNav`. It copies neither them nor their path helper.
- [ ] Every new export has a page in `docs/components/` and tests in `src/test/`.
- [ ] `pnpm exports` has been run. `pnpm lint`, `pnpm type-check`, `pnpm test`, `pnpm build` and gitleaks are green.
- [ ] `src/test/theme-fixed-colours.test.ts` passes without a new allowlist entry.
- [ ] Every text is an optional prop with an English default.

### core-web

- [ ] These files are deleted: `components/app-shell/breadcrumb-trail.ts` and `components/app-shell/breadcrumbs.tsx`.
  core-web keeps no compatibility shim at the old path. The 6 `BreadcrumbTitle` call sites import the library and use
  `segment` and `title`.
- [ ] `components/sidebar-template/index.tsx` shrinks from 255 lines to an adapter of about 45 lines. It filters by
  permission, sets test ids and keeps the `stp-0` padding hook. It no longer has `import * as Icons from "lucide-react"`.
- [ ] The 11 SidebarTemplate users (listed in §8) and the 6 `BreadcrumbTitle` call sites behave as before, except for
  the visible changes listed in §7. Each SidebarTemplate page has exactly one `main` landmark and one scroller for its
  content.
- [ ] The language picker stays in the user dropdown. `components/app-shell/language-selector.tsx` shrinks from 98
  lines to about 25: a `DropdownMenuSub` whose content is a `DropdownMenuRadioGroup`, with one radio item per language,
  the current language checked and no search box. It does not use `LanguageSwitcher`.
  - It can be operated by keyboard alone: open the menu, reach the submenu, pick a language.
  - Switching language keeps the path and the query string.
- [ ] The user menu stays in core-web and uses `APP_SHELL_SIDEBAR_NAME` instead of the string `"app-shell"`.
- [ ] `menu.ts`, `nav.tsx`, `layout-requests.ts` and `app-frame.tsx` stay in core-web.

---

## 2. Context

### What core-web has today

All paths are under `apps/web/src/components/` on core-web `main`.

| File | Lines | What it does | Ties to core-web |
|---|---|---|---|
| `app-shell/breadcrumb-trail.ts` | 137 | Finds the deepest menu entry whose page contains the path, then adds one crumb per remaining segment and skips GUIDs. Outside the menu, the trail is Home followed by the segments. | `isLocale` is passed in. It treats a folder's id as a path (`/${lang}/${item.id}`) and has a guard for `/${lang}` that exists only because Home's key is `"/"`. |
| `app-shell/breadcrumbs.tsx` | 128 | `BreadcrumbsProvider`, `useBreadcrumbs`, and `BreadcrumbTitle`, which remembers a page's title for its segment so the name survives on child pages | Imports core-web's `isLocale` and `useTranslations`. `setBreadcrumbsFromPath(_path, …)` has an unused path argument. |
| `sidebar-template/index.tsx` | 255 | The record-page sidebar: items, the mobile sheet, the active item, and the inset fix from #1543 | Uses `useApplicationConfiguration` and `isActionGranted` to filter items, and `import * as Icons` to render icons by name. |
| `app-shell/language-selector.tsx` | 98 | A cmdk search list inside a `DropdownMenuSub` | Typed on core-web's public-language DTO |
| `app-shell/user-menu.tsx` | 153 | Avatar, profile link, theme submenu (`next-themes`), language, sign out | Hard-codes AppShell's unexported sidebar name `"app-shell"` |

### What the library already ships (0.6.0)

- AppShell draws the crumbs but does not compute them: see `src/custom/app-shell/index.tsx:787-827` and the
  `breadcrumbs` prop in `types.ts:124`. The crumb type is `AppShellBreadcrumb = { label; href? }` (`types.ts:73`).
- `matchActiveHref(hrefs, pathname)` (`match-active-href.ts:22-38`) returns the longest whole-segment match. `/`
  matches only `/`.
- `walkNav` (`nav-tree.ts:66-79`) visits every item together with its folders. `foldersAbove` (`nav-tree.ts:106`)
  returns the folders above the active page, but only their ids, not a trail.
- `LanguageSwitcher` (`src/custom/language-switcher.tsx:53-93`) is a Radix Select. It renders nothing when there are
  fewer than two languages (`:63`) and takes `languages`, `value`, `onValueChange`, `labels.trigger`, `disabled` and
  `className`. It takes no data attributes. This plan checked it and does not use it (D3 = C).
- `components/dropdown-menu` exports `DropdownMenuRadioGroup` (`:128`), `DropdownMenuRadioItem` (`:139`),
  `DropdownMenuSub` (`:212`), `DropdownMenuSubTrigger` (`:218`) and `DropdownMenuSubContent` (`:242`). The language
  submenu is built from these.
- The sidebar primitives are in `src/components/sidebar.tsx`: `SidebarProvider` (`:92`) supports several named
  sidebars, `Sidebar` (`:287`) becomes a sheet on mobile (`:334-360`), and `SidebarInset` (`:492`) always renders
  `<main>`.
- Two existing layouts are close to SidebarTemplate:
  - `SectionLayout` (`section-layout-v2.tsx`) is a bar of buttons or links with state-driven content, with no sheet
    and no collapse.
  - `TabLayout` (`tab-layout.tsx`) is link tabs with its own active-tab rule, with no sheet and no collapse.
- `Combobox` (`custom/combobox.tsx`, cmdk) is the existing searchable picker.

### In-flight work by another session (not merged)

- **Library:** `SidebarInset` gets an `asChild` prop. With it, a sidebar nested in AppShell's inset renders a `<div>`
  instead of a second `<main>`, so AppShell's content area stays the page's one `main` landmark. The diff adds a
  "second `<main>`" entry to the common mistakes in `docs/components/app-shell.md` and adds
  `src/test/sidebar-inset.test.tsx`.
- **core-web:** a PR that edits SidebarTemplate to use the new prop. It needs a library release that contains
  `asChild`.
- Wave 2 starts only after both of those PRs are merged, and builds on the `asChild` API.

### Findings that shape the plan

1. **No picker control works inside a dropdown menu from the keyboard.** Radix Menu prevents Tab inside menu content,
   and its arrow keys move only between menu items (`@radix-ui/react-menu` 2.2.1, `dist/index.mjs:342`). So a
   `SelectTrigger` placed in `DropdownMenuContent` cannot be reached by keyboard, and neither can `ThemeToggle`'s
   ToggleGroup. That is why core-web keeps the picker as menu items (D3 = C) instead of putting `LanguageSwitcher` in
   the dropdown.
2. **Radix Menu has typeahead, as Radix Select does.** In open menu content, typing letters jumps to the matching item
   (`@radix-ui/react-menu` 2.2.1, `dist/index.mjs:343`). Radix Select does the same (`@radix-ui/react-select` 2.4.1,
   `dist/index.mjs:423` and `:535`). The language submenu gets this without extra code, and it stands in for the
   search box.
3. **`BreadcrumbTitle` call sites.**
   - core-web has 6: the role, user, application, edition and tenant layouts, plus `management/logs/audit/details/[id]`.
     The audit page names a segment that is not an id: `"details"`.
   - fedmaritime-web has about 10 call sites of its own and one SidebarTemplate page of its own.
   - Every call site passes exactly one `{ find, title }`. None passes an `href` or an array.
4. **Nobody uses SidebarTemplate's extra features.** No call site in either repository uses `childrens` or passes a
   bare `ReactNode` item.
5. **SidebarTemplate uses fixed colours.** It paints `[&>div]:bg-white dark:[&>div]:bg-black`, and four call sites add
   `*:bg-white`. The library's fixed-colour test rejects these classes.
6. **The icon import loads every icon.** `import * as Icons` with a dynamic key, in a client module, cannot be
   tree-shaken, so every lucide icon ends up in that client chunk.
7. **The padding hook is used in four places.** `stp-0` (it removes the content padding) is used by
   `management/_components/permissions.tsx` (twice) and by the two `features/_components/form.tsx` files.
8. **Floating triggers sit against the inset.**
   - The account layout's `SidebarTrigger` is at `absolute left-2 bottom-2`.
   - The features forms' trigger is at `absolute right-2 top-2`.
   - Both sit inside the content area and position against the nearest positioned ancestor, which is the inset.

### Rules

- **Library rule:** a component goes in the library only if it solves a problem or adds a feature. It takes data and
  texts as props and never knows the backend. Plain layout stays in the app.
- **Public repository:** no customer or person names, no hosts, no real data and no product type names, in code, tests,
  docs or this plan.
- **PRs:** no stacked PRs; every PR targets `main`.
- **Releases:** a release is a `chore(release): x.y.z` PR with a hand-written CHANGELOG entry. Feature PRs add their
  lines under `## Unreleased`, as the in-flight PR does.
- **core-web pins:** core-web bumps the exact pin in `apps/web/package.json` and `packages/ui/package.json` together,
  in its own PR.
- **fedmaritime-web** is pinned at 0.5.0 and gets these pieces later, through its own bump and a core merge (see §7).

---

## 3. Approach

### PR order

```
                    in-flight (other session)
                    L0 SidebarInset asChild ──► release ──► C0 core-web SidebarTemplate uses asChild
                                                                    │ (wave 2 starts when L0 and C0 are merged)
wave 1 (now)                                                        ▼
L1 feat(app-shell): breadcrumbs ──► R1 chore(release) ──► C1 core-web: breadcrumbs + language submenu
                                                                    │
wave 2                                                              ▼
                                L3 feat(app-shell): PageSidebar ──► R2 chore(release) ──► C2 core-web: PageSidebar adapter

later, not planned here: fedmaritime-web bumps 0.5.0 → the R2 version or newer and merges core-web
```

- Every PR targets `main`. L3 is branched from `main` after L0 is merged.
- If L1 merges before the in-flight release, one release can carry both changes. Agree the version with the other
  session rather than fixing a number here.

### Wave 1

#### L1 `feat(app-shell): add the breadcrumb trail and BreadcrumbTitle`

**Task L1.1: the pure trail**

**Files:**

- Create: `src/custom/app-shell/breadcrumb-trail.ts`, without `"use client"`.
- Modify: `src/custom/app-shell/match-active-href.ts`. Export the existing path helper `pathOf` (one keyword) instead
  of copying it.
- Test: `src/test/app-shell-breadcrumb-trail.test.ts`.

**Interfaces:**

```ts
/** A page's own title for one path segment, e.g. a record's name for its id. */
export type BreadcrumbSegmentTitle = { segment: string; title: string; href?: string };

export type BreadcrumbTrailOptions = {
  pathname: string;
  nav: AppShellNavGroup[];
  /** The path the trail starts below, e.g. a locale segment "/en". Home links here. Default "". */
  rootPath?: string;
  /** Segment (or label key) -> text. A segment without one is shown as is. */
  segmentLabels?: Readonly<Record<string, string | undefined>>;
  /** Titles pages set, by segment (BreadcrumbTitle). */
  titles?: ReadonlyMap<string, BreadcrumbSegmentTitle>;
  /** The page a nav entry stands for. Default: item.href. An app whose folder ids are paths passes its own. */
  itemPath?: (item: AppShellNavItem) => string | undefined;
  /** Segments to leave out when no title names them. Default: isGuidSegment. */
  isIdSegment?: (segment: string) => boolean;
  /** Default "Home". */
  homeLabel?: string;
};
export function breadcrumbTrail(options: BreadcrumbTrailOptions): AppShellBreadcrumb[];
export function isGuidSegment(segment: string): boolean;
```

`rootPath` is not called `basePath` on purpose. Next's `basePath` config is a different thing, and `usePathname`
already leaves it out.

**Rule:**

1. Work out the path relative to `rootPath`. When the pathname is not under `rootPath`, use no root.
2. Collect the relative path of every entry that `itemPath` gives (`walkNav`, first entry wins). Skip entries that are
   not under the root.
3. Pick the best entry with `matchActiveHref`.
   - Because paths are relative, the root rule of `matchActiveHref` ("`/` matches only `/`") replaces core-web's guard
     for `/${lang}`.
   - The trail is the entry's folders plus the entry, each as `{ label, href }`.
   - Each remaining segment then adds one crumb. Its label is the page's title for it, else `segmentLabels[segment]`,
     else the segment itself. A segment that `isIdSegment` accepts and that has no title is skipped. The last crumb has
     no `href`.
4. With no matching entry, the trail is `{ label: homeLabel, href: rootPath || "/" }` followed by the segment crumbs.

**Steps:**

- [ ] **Step 1: write the failing tests.** Port every case of core-web's trail tests if it has any, then add these
  cases, with generic nav data such as "Operations › Orders":
  - the deepest entry wins (`/en/ops/orders/42-new` gives Operations, Orders, then the rest);
  - a folder without an `href` is matched through `itemPath`, and without `itemPath` it is not;
  - an out-of-menu path does not match a Home item whose href is the root, nor `/en/home`; it gives Home followed by
    the segments;
  - GUIDs are skipped, and a GUID that has a title shows the title;
  - a title for a segment that is not an id (`"details"`) replaces the label;
  - `href` on a title is used, except on the last crumb;
  - query strings, hashes and trailing slashes are ignored;
  - `segmentLabels` translates a segment;
  - `homeLabel` defaults to "Home";
  - a `rootPath` that does not prefix the path is ignored;
  - `isIdSegment` can be overridden.
- [ ] **Step 2:** run `pnpm jest src/test/app-shell-breadcrumb-trail.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3:** implement the trail, porting from core-web's file. Its own `pathOf`, `trimSlash` and `deepestEntry`
  matching give way to `matchActiveHref` and `walkNav`.
- [ ] **Step 4:** run the test again. Expected: PASS.
- [ ] **Step 5:** run `pnpm exports`, then commit `feat(app-shell): add a breadcrumb trail from the nav and the path`.

**Task L1.2: provider, hook and `BreadcrumbTitle`**

**Files:**

- Create: `src/custom/app-shell/breadcrumbs.tsx` (`"use client"`).
- Test: `src/test/app-shell-breadcrumbs.test.tsx`. Mock `next/navigation` the way `app-shell-render.test.tsx` does.

**Interfaces:**

```tsx
export type BreadcrumbsLabels = { home?: string };
export type BreadcrumbsProviderProps = Pick<
  BreadcrumbTrailOptions,
  "nav" | "rootPath" | "segmentLabels" | "itemPath" | "isIdSegment"
> & { labels?: BreadcrumbsLabels; children: React.ReactNode };
export function BreadcrumbsProvider(props: BreadcrumbsProviderProps): React.JSX.Element;
export function useBreadcrumbs(): {
  breadcrumbs: AppShellBreadcrumb[];
  setSegmentTitle: (title: BreadcrumbSegmentTitle) => void;
};
/** Rendered by a page or layout (a Server Component too); renders nothing. */
export function BreadcrumbTitle(props: BreadcrumbSegmentTitle): null; // D5 = A
```

**Behaviour, ported:**

- Titles are remembered by segment for as long as the provider lives, so a record's child pages keep its name.
- Setting the same `title` and `href` again keeps the state unchanged, so nothing re-renders.
- `BreadcrumbTitle` runs an effect keyed on `segment`, `title` and `href`. These are primitives, so the dependencies
  stay stable even when a parent re-renders.
- The dead `_path` argument is dropped.
- `useBreadcrumbs` outside the provider throws a clear error.

**Steps:**

- [ ] **Step 1: write the failing tests.**
  - The provider over a nav gives the expected `breadcrumbs`.
  - `<BreadcrumbTitle segment={id} title="Alpha" />` turns the id crumb into "Alpha".
  - After a re-render on `…/id/claims`, the crumb is still "Alpha".
  - Changing the title updates the crumb.
  - Setting the same title twice causes no extra render; check with a render counter.
  - `labels.home` is used.
  - The hook throws outside the provider.
  - Combined with `AppShell`: the header shows the crumbs and the `pageTitle` from the last crumb.
- [ ] **Step 2:** run the tests. Expected: FAIL.
- [ ] **Step 3:** implement.
- [ ] **Step 4:** run the tests. Expected: PASS.
- [ ] **Step 5:** run `pnpm exports`, then commit `feat(app-shell): add BreadcrumbsProvider and BreadcrumbTitle`.

**Task L1.3: the shell's sidebar name (D2 = A)**

- [ ] **Step 1:** add a failing test to `src/test/app-shell-render.test.tsx`. Assert that `APP_SHELL_SIDEBAR_NAME` is
  `"app-shell"` and that a `useSidebar(APP_SHELL_SIDEBAR_NAME)` consumer inside `userMenu` sees the shell's state.
- [ ] **Step 2:** in `src/custom/app-shell/index.tsx`, export
  `export const APP_SHELL_SIDEBAR_NAME = "app-shell"` and use it in place of the private `SIDEBAR_NAME`
  (about 3 lines).
- [ ] **Step 3:** commit `feat(app-shell): export the shell's sidebar name`.

**Task L1.4: docs, check, PR**

- [ ] Create `docs/components/breadcrumbs.md`, with these parts:
  - the two modules;
  - a minimal example with a locale `rootPath`, `segmentLabels` and `itemPath`;
  - `BreadcrumbTitle` in a Server Component layout;
  - common mistakes:
    - importing `breadcrumbTrail` from a client module on the server;
    - an `itemPath` that is a new function on every render;
    - expecting titles to be forgotten when the page unmounts.
- [ ] Link the page from `docs/components/app-shell.md`, in the `breadcrumbs` prop row and in "Also exported", and
  from `README.md`.
- [ ] In `app-shell.md`, add `pathOf` to "Also exported" and `APP_SHELL_SIDEBAR_NAME` to the `userMenu` row.
- [ ] Add `## Unreleased` → **Added** lines to `CHANGELOG.md`.
- [ ] Run the library checks. Expected: green.
- [ ] Open the PR. The examples use generic data only.

#### R1 `chore(release): x.y.z`

The changes are additive, so this is the next patch, unless `## Unreleased` already holds a breaking change. After the
merge, an owner pushes the tag `ui-v<version>`. Wait until the package is published before C1.

#### C1 core-web: `refactor(app-shell): use the library breadcrumbs and a language submenu`

Work in a fresh core-web worktree from `origin/main`.

- [ ] **Step 0: re-check the counts.** This plan's counts come partly from a local core-web checkout that was behind
  `origin/main`. On `origin/main`, re-grep for `BreadcrumbTitle`, `components/app-shell/breadcrumbs` and the e2e tests
  that use the language selector. Check the in-flight core-web PR's file list: if it also edits the five record
  layouts, land C1 after it or agree the merge order with that session.
- [ ] **Step 0b: give notice downstream.** Before C1 merges, tell the fedmaritime-web maintainers that the old
  breadcrumbs path is going away with no shim (see §7).

**Files:**

- Modify: `apps/web/package.json`, `packages/ui/package.json` (both set to the R1 version) and `pnpm-lock.yaml`.
- Modify: `apps/web/src/components/app-shell/app-frame.tsx`. Use the library `BreadcrumbsProvider`, with:
  - `rootPath={`/${lang}`}`, where `lang` comes from `useParams`;
  - `segmentLabels` from `{ ...t.Default, ...t.AbpUiNavigation }`, memoised;
  - a stable `itemPath = (item) => item.href ?? `/${lang}/${item.id}``. Folder keys in `menu.ts` are paths, and that is
    core-web's own convention;
  - `labels={{ home: t.AbpUiNavigation.Home }}`.

  Nothing else changes here: `userMenu` is still `<UserMenu languages={languages} user={user} />`.
- Rewrite `apps/web/src/components/app-shell/language-selector.tsx` in place (D3 = C), from 98 lines to about 25.
  - It keeps the `LanguageSelector` name, its `languagesList` prop and the `Languages` type, so the imports in
    `user-menu.tsx`, `app-frame.tsx` and the main layout do not change.
  - The `DropdownMenuSubTrigger` keeps today's look: the current culture code, then
    `t.AbpUiNavigation.ChangeLocale`.
  - The `DropdownMenuSubContent` holds a
    `DropdownMenuRadioGroup value={lang} onValueChange={(code) => router.push(…)}`. It pushes
    `/${code}/${rest of the path}${query}`, the same URL the old selector built.
  - Each language with a `cultureName` gets one `DropdownMenuRadioItem value={cultureName}`, labelled with its
    `displayName` and carrying `data-testid={`language-${cultureName}`}`.
  - The cmdk `Command*` imports, the `filterLanguages` function and the `Select.Placeholder` and `Select.ResultLabel`
    texts go. Remove those text keys only if nothing else uses them.
- Modify: `apps/web/src/components/app-shell/user-menu.tsx`. Replace `const SIDEBAR = "app-shell"` with
  `APP_SHELL_SIDEBAR_NAME` from the library (D2 = A).
- Delete: `components/app-shell/breadcrumb-trail.ts` and `components/app-shell/breadcrumbs.tsx`, with no shim
  (D5 = A). Port any core-web tests of them into L1's cases first.
- Modify the 6 `BreadcrumbTitle` call sites. Each changes its import to
  `@ayasofyazilim-clomerce/ui/custom/app-shell/breadcrumbs` and its props from `replacements={{ find: x, title: y }}`
  to `segment={x} title={y}`. The files are the role, user, application, edition and tenant layouts under
  `app/[lang]/(main)/(core)/management/…/[id]/layout.tsx`, and `management/logs/audit/details/[id]/page.tsx`.
- Update the e2e tests that typed into the old search box: they now pick a radio item by its `data-testid`.

**Steps:**

- [ ] Run `pnpm --filter web run init`, `pnpm lint` (the `data-testid` rule), `pnpm test`, `pnpm type-check` and
  `pnpm build`.
- [ ] Do the browser checks in §8 (breadcrumbs, language).
- [ ] Open the PR with screenshots: en and tr, light and dark, desktop and phone.

### Wave 2

**Gate.** Both in-flight PRs (L0 in the library, C0 in core-web) are merged, and a library release contains
`asChild`.

- Re-read `apps/web/src/components/sidebar-template/index.tsx` on core-web `origin/main` and diff it against the
  255-line snapshot this plan was written from. Carry every change into L3, including the wording of the #1543
  comment.
- Re-grep both repositories for call sites. This plan's counts come from the snapshot and from local checkouts.

#### L3 `feat(app-shell): add PageSidebar`

**Files:**

- Create: `src/custom/app-shell/page-sidebar.tsx` (`"use client"`), `docs/components/page-sidebar.md`.
- Modify:
  - `docs/components/app-shell.md`: point the common mistake "a second `<main>`" at `PageSidebar`;
  - `README.md`: add a link;
  - `package.json`: run `pnpm exports`;
  - `CHANGELOG.md`: add under `## Unreleased`.
- Test: `src/test/page-sidebar.test.tsx`, and extend `src/test/app-shell-render.test.tsx`.

**Interfaces** (D4, the recommended options):

```tsx
/** One entry of a page's section menu: a link (`href`) or a button (`onSelect`). Shaped like AppShellNavAction. */
export type PageSidebarItem = {
  id: string;
  label: string;
  /** Decorative, rendered at 16px inside an aria-hidden wrapper. */
  icon?: React.ReactNode;
  href?: string;
  onSelect?: () => void;
  /** Overrides the path match, e.g. a section kept in state rather than in the URL. */
  isActive?: boolean;
  dataAttributes?: Record<`data-${string}`, string>;
};
export type PageSidebarLabels = {
  mobileTitle?: string;       // "Sections"
  mobileDescription?: string; // "Page sections"
  toggleSidebar?: string;     // "Toggle sections"
};
export type PageSidebarProps = {
  /** The sidebar's name in its own provider; SidebarTrigger and SidebarMenuButton inside take it too. */
  name: string;
  items?: PageSidebarItem[];
  /** Shown instead of the item menu, e.g. a settings panel. */
  content?: React.ReactNode;
  header?: React.ReactNode;
  footer?: React.ReactNode;
  side?: "left" | "right";                     // "left"
  collapsible?: "icon" | "offcanvas" | "none"; // "icon"
  defaultOpen?: boolean;                       // true
  labels?: PageSidebarLabels;
  classNames?: { root?: string; sidebar?: string; inset?: string; content?: string };
  style?: React.CSSProperties;
  children: React.ReactNode;
};
export function PageSidebar(props: PageSidebarProps): React.JSX.Element;
```

**Markup:** the same as core-web's, with these changes.

- **Provider.** `SidebarProvider` keeps `relative min-h-full overflow-hidden`, adds `flex-row-reverse` on the right, and
  gets `defaultOpen={defaultOpen ? [name] : []}`.
- **Sidebar.** `Sidebar` keeps `absolute z-50 h-full`, but its surface becomes `[&>div]:bg-background`, a token, in
  place of `bg-white` and `bg-black`. Then come `SidebarHeader className="border-b"`, `SidebarContent` and
  `SidebarFooter`, and `SidebarRail` with `labels.toggleSidebar`.
- **Inset and content area.**
  - The inset is `<SidebarInset asChild className="h-full min-h-full min-w-0 overflow-clip group/page-sidebar …">`
    wrapping a `<div>`, with the #1543 comment kept above it. It keeps `relative` from `SidebarInset`.
  - Inside it, the content area is
    `<div data-slot="page-sidebar-content" className="flex h-full flex-1 flex-col overflow-auto p-2 …">`.
  - The content area has no `relative`, so floating triggers stay pinned to the inset while the content scrolls.
- **Active item.** `item.isActive ?? (item.href === matchActiveHref(hrefs, pathname))`. An active link gets
  `aria-current="page"`; an active button gets `aria-current="true"`.
- **Rendering.** An item with an `href` is a `Link` that receives `dataAttributes`. Any other item is a button that
  receives `dataAttributes` and calls `onSelect`. The tooltip is the item's label.
- **Mobile sheet.** On mobile, choosing an item closes the sheet, as AppShell already does.
- **Icon wrapper.** AppShell's `ItemIcon` and `hasContent` (`index.tsx:132-147`) are private, and importing them from
  the index would pull in all of AppShell. Move them into a small module, `src/custom/app-shell/item-icon.tsx` (a new
  subpath export, about 15 lines), and import it from both files. Do not copy them.
- **Dropped from core-web's version.**
  - Sub-items (`childrens`) and bare `ReactNode` items: no caller uses them.
  - Permission logic and icon names: the core-web adapter handles both.
  - The `stp-0` hook: core-web passes it through `classNames.content`.

**Steps:**

- [ ] **Step 1: write the failing tests.**
  - Rendered alone, there is no `main`.
  - Inside `AppShell`, `getAllByRole("main")` has length 1, including with a second `PageSidebar` nested in the first.
    This is the permissions-inside-a-record case.
  - The inset is a `DIV` with `data-slot="sidebar-inset"` and the classes `relative`, `min-w-0` and `overflow-clip`.
  - The content area has `overflow-auto` and does not have `relative`.
  - A link item gets `href`, `data-testid` and `aria-current` on the `matchActiveHref` match.
  - On a sub-path not in the items, the parent item is the active one.
  - `isActive` overrides the path match.
  - A button item calls `onSelect`.
  - With `useIsMobile` mocked to `true`, the sheet title comes from `labels.mobileTitle`, and choosing an item closes
    the sheet.
  - `side="right"` adds `flex-row-reverse`.
  - `content` replaces the items; `header` and `footer` render.
  - English defaults apply, and labels that are passed replace them.
  - Icons sit inside an `aria-hidden` wrapper.
- [ ] **Step 2:** run the tests. Expected: FAIL.
- [ ] **Step 3:** implement the component.
- [ ] **Step 4:** run the tests, then `pnpm test`. Expected: PASS. `theme-fixed-colours` passes with no new allowlist
  entry.
- [ ] **Step 5:** write `docs/components/page-sidebar.md`:
  - props table;
  - "inside AppShell" example;
  - floating trigger example;
  - a section kept in state, using `isActive` and `onSelect`;
  - common mistakes:
    - a `relative` on the content area;
    - a `<main>` in the children;
    - filtering items inside the component instead of before it.
- [ ] **Step 6:** run `pnpm exports`, then commit `feat(app-shell): add PageSidebar for a page's section menu`.
- [ ] **Step 7: look in a real app.**
  - Run `pnpm build && pnpm pack`. In a throwaway core-web worktree, install the tarball in `apps/web` and
    `packages/ui`, without committing it.
  - Run the §8 checks on the 11 pages.
  - Open the PR with screenshots.

#### R2 `chore(release): x.y.z`

This is the version after the release that carries `asChild`. Bump as in R1.

#### C2 core-web: `refactor(sidebar-template): use the library PageSidebar`

**Files:**

- Modify: the two pins and `pnpm-lock.yaml`.
- Rewrite `apps/web/src/components/sidebar-template/index.tsx` as the adapter (D4d, option A), about 45 lines.
  - Keep `"use client"` and `"use no memo"`.
  - Keep `NavItem` as `{ id, name, action: string | (() => void | Promise<void>), icon?: ReactNode, isActive?,
    permissions?, condition? }`.
  - Filter items on `condition !== false` and `isActionGranted(permissions, policies)`.
  - Map each item:
    - `name` → `label`;
    - a string `action` → `href`, and a function `action` → `onSelect`;
    - `id` → `dataAttributes: { "data-testid": id }`. e2e tests select by these ids.
  - Pass the class props:
    - `className` → `classNames.sidebar`;
    - `insetClassName` → `classNames.inset`;
    - `containerClassName` → `classNames.root`;
    - `classNames.content = "has-[>.stp-0]:p-0"`.
  - Pass translated `labels`. Add `Default.PageSidebar.Sections` and `Default.PageSidebar.Toggle` to every language
    file. Today these texts fall back to the primitive's English.
- Modify the icon call sites (`icon: "SquarePen"` → `icon: <SquarePen />`):
  - `app/[lang]/(main)/(core)/account/layout.tsx`;
  - `…/identity/roles/[roleId]/layout.tsx`, `…/identity/users/[userId]/layout.tsx`;
  - `…/openiddict/applications/[applicationId]/layout.tsx`;
  - `…/saas/editions/[editionId]/layout.tsx`, `…/saas/tenants/[tenantId]/layout.tsx`.

  In the four layouts that pass `className="*:bg-white"`, drop it: the library's token surface replaces it.
- No change expected in `management/_components/permissions.tsx`, `appearance/_components/appearance-form.tsx`, the two
  `features/_components/form.tsx` files or `components/back-to-list.tsx`. Verify them.

**Steps:**

- [ ] Run `pnpm --filter web run init`, `pnpm lint`, `pnpm test`, `pnpm type-check` and `pnpm build`.
- [ ] Do the browser checks in §8 on all 11 pages.
- [ ] Open the PR with screenshots.

---

## 4. OSS used

Versions are the installed ones, taken from `pnpm-lock.yaml`. Paths under `node_modules/` refer to those versions.

| Package | Version | What it does here | Where |
|---|---|---|---|
| `next` (peer) | 16.4.6 (`pnpm-lock.yaml:6425`) | `usePathname` in the provider and in `PageSidebar`; `next/link` for crumbs and items | https://nextjs.org/docs/app/api-reference/functions/use-pathname |
| `@radix-ui/react-slot` | 1.5.0 (`pnpm-lock.yaml:2569`) | `SidebarInset asChild` (in-flight) renders the inset as our `<div>` | `src/components/sidebar.tsx:4`; in-flight diff to `SidebarInset` |
| `@radix-ui/react-dropdown-menu` | 2.2.1 (`pnpm-lock.yaml:2260`) | core-web's language submenu: radio group and radio items, through the library's `components/dropdown-menu` | `src/components/dropdown-menu.tsx:128,139,212,218,242` |
| `@radix-ui/react-menu` | 2.2.1 (`pnpm-lock.yaml:2348`) | Under the dropdown. Typeahead in menu content stands in for the search box (`:343`). Tab is prevented in menu content (`:342`), which is why no Select goes in the dropdown. | `node_modules/@radix-ui/react-menu/dist/index.mjs:342,343` |
| `next-themes` (peer) | 0.4.6 (`pnpm-lock.yaml:6419`) | Stays in core-web's user menu (D2) | `src/custom/theme-toggle.tsx:5` uses it already |

Checked and not used: `@radix-ui/react-select` 2.4.1 (through `LanguageSwitcher`; D3 = C) and `cmdk` 1.1.1 (through
`Combobox`; no search, since D3 ≠ B).

The library's own code reused:

- `matchActiveHref` (`match-active-href.ts:22-38`);
- `pathOf` (`match-active-href.ts:2-7`), which this plan exports;
- `walkNav` (`nav-tree.ts:66-79`);
- `AppShellBreadcrumb` and `AppShellNavItem` (`types.ts:4-34`, `:73`);
- AppShell's crumb rendering (`index.tsx:787-827`);
- the sidebar primitives (`sidebar.tsx:92`, `:287`, `:427`, `:459`, `:492`);
- the dropdown-menu parts named above, in core-web's language submenu.

---

## 5. Custom code

Each piece needs approval. The sizes are estimates for the options chosen on 2026-12-10.

| # | Piece | Size | Options checked, and why none fits |
|---|---|---|---|
| 1 | `custom/app-shell/breadcrumb-trail.ts` | ~90 lines | AppShell draws crumbs but takes them ready-made. `foldersAbove` returns folder ids, not a trail. `matchActiveHref` and `walkNav` are used, not copied. No installed package builds a trail from a nav tree. npm packages were not surveyed; a dependency would have to know `AppShellNavGroup`, which none can. Ported from core-web's 137 lines, minus its own matching and path helpers. |
| 2 | `custom/app-shell/breadcrumbs.tsx` | ~85 lines | Nothing in the library lets a page name its own segment (`BreadcrumbTitle`). The `breadcrumbs` prop on AppShell is a static array. Ported from core-web's 128 lines, without the i18n and locale imports and without the dead argument. |
| 3 | `custom/app-shell/page-sidebar.tsx` | ~150 lines | `SectionLayout` is a bar of buttons with no sheet, collapse or rail. `TabLayout` is link tabs with its own active rule and no sheet. `AppShell` is the app-level frame with a header and ⌘K, and cannot be nested. The sidebar primitives are what this component composes. What it adds is the problem core-web hit twice: a collapsible section sidebar nested in the shell's content area, with one `main` landmark, a single content scroller (#1543), triggers pinned to the inset, a mobile sheet that closes on select, and the active item from `matchActiveHref`. It replaces core-web's 255 lines. |
| 4 | `APP_SHELL_SIDEBAR_NAME` export | ~3 lines | D2 = A. It types a name that is documented today only as a string. |
| 5 | `pathOf` export | 1 line | It saves a copy in item 1. |
| 6 | `custom/app-shell/item-icon.tsx` | ~15 lines, moved | AppShell's private `ItemIcon` and `hasContent`, moved so `PageSidebar` can share them without copying them or importing all of AppShell. |

- **Tests:** about 480 lines (trail ~150, provider ~110, PageSidebar ~200, render additions ~20).
- **Docs:** about 220 lines (two new pages plus edits).
- **New library source:** about 330 lines, plus about 15 lines moved (item 6).

**core-web:**

| Change | Lines |
|---|---|
| `sidebar-template/index.tsx`: a ~45-line adapter in place of 255 | −210 |
| `language-selector.tsx`: a ~25-line radio submenu in place of 98 (D3 = C) | −73 |
| Deleted `breadcrumb-trail.ts` (137) and `breadcrumbs.tsx` (128), no shim (D5 = A) | −265 |
| `app-frame.tsx`: library provider configuration | +15 |
| `user-menu.tsx`: the library constant in place of the string | ~0 |
| 6 icon call sites, 6 `BreadcrumbTitle` call sites, two new text keys per language | about ±0 |
| **Net** | **about −530** |

core-web's language submenu is about 25 lines composed from library primitives. It is plain composition, so it stays
in core-web and needs no library approval. The user menu (D2 = A) adds no new component.

---

## 6. Files

### Library (`ayasofyazilim-ui`)

| PR | Create | Modify |
|---|---|---|
| L1 | `src/custom/app-shell/breadcrumb-trail.ts`, `src/custom/app-shell/breadcrumbs.tsx`, `src/test/app-shell-breadcrumb-trail.test.ts`, `src/test/app-shell-breadcrumbs.test.tsx`, `docs/components/breadcrumbs.md` | `src/custom/app-shell/match-active-href.ts` (export `pathOf`), `src/custom/app-shell/index.tsx` (`APP_SHELL_SIDEBAR_NAME`), `src/test/app-shell-render.test.tsx`, `docs/components/app-shell.md`, `README.md`, `package.json` (exports), `CHANGELOG.md` (Unreleased) |
| R1 | none | `package.json` (version), `CHANGELOG.md` |
| L3 | `src/custom/app-shell/page-sidebar.tsx`, `src/custom/app-shell/item-icon.tsx` (moved out of `index.tsx`), `src/test/page-sidebar.test.tsx`, `docs/components/page-sidebar.md` | `src/custom/app-shell/index.tsx` (import `ItemIcon`), `src/test/app-shell-render.test.tsx`, `docs/components/app-shell.md`, `README.md`, `package.json` (exports), `CHANGELOG.md` (Unreleased) |
| R2 | none | `package.json` (version), `CHANGELOG.md` |

### core-web

All paths are under `apps/web/src/` except the pins and the lockfile, which are given from the repository root.

**C1:**

- Modify: `apps/web/package.json`, `packages/ui/package.json` and `pnpm-lock.yaml` (the pins).
- Modify: `components/app-shell/app-frame.tsx` (the breadcrumbs provider) and `components/app-shell/user-menu.tsx`
  (the sidebar-name constant).
- Rewrite in place: `components/app-shell/language-selector.tsx` (the radio submenu).
- Modify, only if no other file uses them: `language-data/core/Default/resources/*.json`, to remove
  `Select.Placeholder` and `Select.ResultLabel`.
- Modify: the e2e tests that used the old search box.
- Modify the 6 `BreadcrumbTitle` call sites:
  - `app/[lang]/(main)/(core)/management/identity/roles/[roleId]/layout.tsx`;
  - `…/identity/users/[userId]/layout.tsx`;
  - `…/openiddict/applications/[applicationId]/layout.tsx`;
  - `…/saas/editions/[editionId]/layout.tsx`;
  - `…/saas/tenants/[tenantId]/layout.tsx`;
  - `…/logs/audit/details/[id]/page.tsx`.
- Delete: `components/app-shell/breadcrumb-trail.ts` and `components/app-shell/breadcrumbs.tsx`. No shim is left at
  the old path.

**C2:**

- Modify: the pins and the lockfile.
- Rewrite: `components/sidebar-template/index.tsx`.
- Modify the icon call sites: `app/[lang]/(main)/(core)/account/layout.tsx` and the five record layouts above.
- Modify: `language-data/core/Default/resources/*.json`, every language.
- Verify only: `management/_components/permissions.tsx`, `management/appearance/_components/appearance-form.tsx`, the
  two `features/_components/form.tsx` files and `components/back-to-list.tsx`.

### fedmaritime-web

No changes in this plan. Its next core merge has to edit its own call sites (see §7).

---

## 7. Risks

- **Rollback.**
  - The library changes are additive: new modules and exports, no changed prop. Reverting C1 or C2 in core-web
    restores the old files, and the raised pin can stay.
  - L3 builds on `asChild`. If the in-flight work is reverted, revert L3 with it.
- **Language picker: one visible change.**
  - The picker stays where it is, in the user dropdown's language submenu, but the search box goes.
  - The list becomes radio items, with a check on the current language. Radix Menu's typeahead stands in for the
    search: typing letters jumps to the matching language (§2, finding 2).
  - With the handful of languages a tenant usually enables, that is enough. A long list means a taller submenu to
    scroll, so count the languages the dev backend's public list returns before C1.
  - e2e tests that typed into the old search box must be updated in C1.
- **Other visible changes.**
  - The page sidebar's surface uses the `--background` token: near-black in dark mode instead of `#000`, and it now
    follows the theme configurator.
  - On a sub-path that is not an item (`…/roles/{id}/x`), the closest item now highlights. Before, nothing did.
  - On phones, choosing a section closes the sheet.
  - Section-sidebar texts (sheet title, rail) get core-web translations instead of the primitive's English.
- **fedmaritime-web waits on R2 and a core-web merge.**
  - It is pinned at 0.5.0, so the same bump also brings 0.6.0's changes (the theme tokens).
  - The merge is fedmaritime-web's work and is not planned here.
- **fedmaritime-web's call sites need edits at its next core merge (D5 = A, no shim).**
  - Its own pages hold about 10 `BreadcrumbTitle` call sites that import `@/components/app-shell/breadcrumbs`. C1
    deletes that file and keeps no shim, so after the merge those pages fail `type-check` and `build` until they are
    edited.
  - The edit is mechanical: change the import to `@ayasofyazilim-clomerce/ui/custom/app-shell/breadcrumbs`, and change
    `replacements={{ find: x, title: y }}` to `segment={x} title={y}`.
  - After C2 its own SidebarTemplate page keeps working through the adapter path, but its icon names must become
    elements (`icon: <IdCard />`).
  - The merge PR also gets core-web's own edits to the `(core)` pages, which merge cleanly.
  - Mitigation: C1's step 0b notice, and the edit pattern above, which goes in C1's PR description.
- **Clash with the in-flight `SidebarInset` work.**
  - That session edits core-web's SidebarTemplate and the library's `sidebar.tsx`, `app-shell.md` and `CHANGELOG.md`.
  - L3 and C2 start only after both of its PRs merge, and they re-read and diff core-web's file then.
  - If `asChild` changes in review (a rename, or a different element), L3 follows it.
  - Expect a `## Unreleased` conflict in `CHANGELOG.md`; resolve it by keeping both entries.
  - Tell the other session about L1 and R1 so the two releases are sequenced, not duplicated.
- **Server layouts passing icon elements to a client adapter.** Lucide elements are already created in these server
  layouts (`KeyIcon` in the record headers), so this is a known-good pattern. Still check the console for hydration
  warnings. `BackToList`'s `Slot`/lazy-element note does not apply: `PageSidebar` creates its own links.
- **The first paint of a record crumb shows no name.** The title arrives after `BreadcrumbTitle`'s effect, the same as
  today; this plan does not change it.
- **Titles last for the app's lifetime.** They are remembered by segment, the same as today. The audit page's
  `"details"` title applies to every `details` segment afterwards; that is the existing behaviour.
- **Ctrl+B and nested providers.** Ctrl+B still toggles every sidebar in each provider, so the shell and the page
  sidebar toggle together. That is unchanged.
- **Public repository.** Docs and tests use generic data ("Orders", "Alpha", `example.com`), no tenant or product
  names.

---

## 8. Verification

### Library

- [ ] `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm type-check`, `pnpm test` and `pnpm build`.
- [ ] `gitleaks git --redact --no-banner .`
- [ ] The new tests in §3 fail before the change and pass after it.
- [ ] Light and dark, with English defaults and with labels passed in, checked in the throwaway core-web install
  (L3, step 7).

### core-web

After C1 and again after C2, run `pnpm --filter web run init`, `pnpm lint`, `pnpm test`, `pnpm type-check` and
`pnpm build`. Then check in a browser on the dev deployment, with the person signed in, at these settings:

- en and tr;
- light and dark;
- desktop at 1280px and wider;
- phone at 375px, where the sidebars are sheets because the mobile breakpoint is 768.

**The 11 SidebarTemplate users** (C2):

| # | File | Pages to open |
|---|---|---|
| 1 | `account/layout.tsx` | `/[lang]/account/personal-information`, `change-password`, `sessions`, `security-logs` |
| 2 | `identity/roles/[roleId]/layout.tsx` | the role's Details, `assignable-roles`, `claims`, `move-all-users`, `permissions` |
| 3 | `identity/users/[userId]/layout.tsx` | the user's Details, `claims`, `lock`, `permissions`, `sessions`, `set-password`, `two-factor` |
| 4 | `openiddict/applications/[applicationId]/layout.tsx` | Details, `life-token`, `permissions` |
| 5 | `saas/editions/[editionId]/layout.tsx` | Details, `features`, `move-all-tenants` |
| 6 | `saas/tenants/[tenantId]/layout.tsx` | Details, `features`, `set-password` |
| 7 | `management/_components/permissions.tsx` | the `permissions` pages of 2, 3 and 4: right-hand offcanvas sidebar nested in the record sidebar |
| 8 | `editions/[editionId]/features/_components/form.tsx` | edition `features`: right sidebar nested, top-right trigger |
| 9 | `tenants/[tenantId]/features/_components/form.tsx` | tenant `features`: the same |
| 10 | `management/appearance/_components/appearance-form.tsx` | `/[lang]/management/appearance`: right offcanvas with a `content` panel and a custom width |
| 11 | `components/back-to-list.tsx` | the "back to list" entry in the headers of 2 to 6 |

On each page:

- [ ] **One `main` landmark.** `document.querySelectorAll("main").length === 1`.
- [ ] **One content scroller (the #1543 check).** With content long enough to scroll (e.g. the permissions tree
  expanded), run:

  ```js
  [...document.querySelectorAll("body *")]
    .filter((el) => {
      const { overflowY } = getComputedStyle(el);
      return (overflowY === "auto" || overflowY === "scroll") && el.scrollHeight > el.clientHeight + 1;
    })
    .map((el) => el.dataset.slot ?? el.tagName);
  ```

  - Expected: exactly one entry for the content, `page-sidebar-content`, the innermost one on nested pages.
  - Allowed besides it: the sidebar's own list (`sidebar-content`), when that list is long.
  - Never expected: `sidebar-inset` or the shell's `MAIN`.
  - On screen: one vertical scrollbar beside the content, never two side by side.
- [ ] **Pinned triggers.** The account page's bottom-left trigger (below `lg`) and the features page's top-right
  trigger stay put while the content scrolls.
- [ ] **No horizontal overflow.** Wide content (the 800px feature inputs on the edition features page) does not widen
  the inset. `min-w-0` is at work.
- [ ] **Active item.** The right item is active on every subpage. Permission groups and feature groups highlight from
  state.
- [ ] **Phone sheet.** The sheet opens from the trigger, closes after choosing an item, and its title is translated.
- [ ] **Test ids and console.** `data-testid` values on items are unchanged, and the console shows no hydration
  warning.
- [ ] **View-only user.** With a test user who lacks the identity update permissions, the permission-gated items are
  hidden (the user's Lock, Set password and Two-factor, and the role's Details).

**Breadcrumbs** (C1):

- [ ] **Records.** The role, user, application, edition and tenant crumbs show the record's name instead of its id.
- [ ] **Child pages.** The name stays on child pages: Role › *name* › Claims.
- [ ] **Audit-log details.** The page shows the translated "details" crumb.
- [ ] **Menu pages.** A page in the menu shows its folders, e.g. Management › Identity › Role. A page outside the menu
  shows Home followed by its segments.
- [ ] **Language.** The crumbs follow en and tr.
- [ ] **Phone.** Only the last crumb shows.

**Language submenu** (C1). Run the keyboard check once starting in en and once starting in tr:

- [ ] **Keyboard only.**
  - Tab to the user button in the sidebar footer, and press Enter or Space: the user menu opens.
  - Use the arrow keys to reach the language entry. Right arrow (or Enter) opens the submenu, with focus on a language.
  - Use the arrow keys to reach the other language, and press Enter. The page reloads in that language at the same path
    and query string, `?returnTo=` included.
  - Escape closes the submenu, then the menu.
- [ ] **Typeahead.** In the open submenu, typing the first letters of a language moves focus to it.
- [ ] **Current language.** The current language is checked, and the trigger shows its code, in light and dark.
- [ ] **Mouse and touch.** The same works on desktop and on the phone. On the phone the menu opens below the button.
- [ ] **Icon rail.** With the sidebar collapsed, the avatar button opens the same menu, with the submenu in it.
- [ ] **Test ids.** Every language item has its `data-testid`, and the updated e2e tests pass.

---

## 9. Decisions

The recommended option is first in each table. Line counts are new or changed lines, not counting deletions. The options
chosen on 2026-12-10 are marked **Chosen 2026-12-10**; the other options are kept for the record.

| Decision | Chosen 2026-12-10 |
|---|---|
| D1 | A: one PR per piece, two releases |
| D2 | A: the user menu stays in core-web; the library exports `APP_SHELL_SIDEBAR_NAME` |
| D3 | C: a radio submenu in core-web's user dropdown; `LanguageSwitcher` is not used |
| D4 | A for D4a, D4b, D4c and D4d |
| D5 | A, with no compatibility shim in core-web |

### D1. How to split the library PRs

**Chosen 2026-12-10: A.**

| Option | What | Cost |
|---|---|---|
| **A. One PR per piece, two releases (recommended; Chosen 2026-12-10)** | L1 holds breadcrumbs (and the sidebar-name export); L3 holds PageSidebar. Breadcrumbs ship now; PageSidebar waits for the in-flight work. | Same code. Two release PRs (~20 lines each) and two core-web pin bumps. Reviews of ~550 and ~460 lines. |
| B. Breadcrumbs and user menu in one PR, then PageSidebar | The pairing the brief suggests | Only differs from A if D2 = C: that PR grows by ~260 lines. |
| C. One PR and one release after the in-flight work | Fewest releases | Breadcrumbs wait on another session's two PRs. One review of ~1,000 lines. |

### D2. The user menu

**Chosen 2026-12-10: A.**

| Option | What | Cost |
|---|---|---|
| **A. Keep it in core-web, and export the shell's sidebar name (recommended; Chosen 2026-12-10)** | It is an avatar button and a dropdown of the app's own routes, language and theme choice, and sign-out. That is plain composition, which the library rule keeps in the app. The only shell knowledge it needs is AppShell's sidebar name, which core-web hard-codes as `"app-shell"`. Export `APP_SHELL_SIDEBAR_NAME`. | Library ~3 lines, ~10 test lines, ~3 doc lines. core-web ~2 lines. |
| B. Keep it in core-web, with no library change | Drop the move outright; the name stays a documented string. | 0 lines |
| C. Move it as `AppShellUserMenu` | `user: { name, description?, avatarUrl? }`, a slot for the menu entries, `labels`. Almost all of its body would be slots, the "too plain" case. Its theme choice would also need a menu-item version of `ThemeToggle` (finding 1). | Library ~110 source, ~90 tests, ~60 docs. core-web −150 + ~30. |

### D3. The language picker

**Chosen 2026-12-10: C.** The picker stays in the user dropdown as `DropdownMenuSub` + `DropdownMenuRadioGroup` in
core-web. Nothing moves to the sidebar footer, and `LanguageSwitcher` is not used.

| Option | What | Cost |
|---|---|---|
| **A. `LanguageSwitcher` as it is, in the sidebar footer above the user button (recommended)** | Follows the owner's call: one language component, typeahead instead of search. It must leave the dropdown (finding 1). The footer keeps it close to where it was, has room, and shows inside the phone sheet; it is hidden in the icon rail. | Library 0. core-web ~+25 / −98. |
| A2. The same, in AppShell's `headerActions` | Always visible, including in the rail. | The same as A. On phones the header gets crowded, and `LanguageSwitcher` has no compact mode. |
| B. Add an optional search to `LanguageSwitcher` first | Keeps search. | Library ~60 source, ~60 tests, ~15 docs. It duplicates `Combobox` (cmdk), which already is the searchable picker, while Select's typeahead covers short lists. Not recommended. If search is required, use `Combobox` in core-web instead (~30 lines, no library change). |
| **C. Keep it in the user menu as `DropdownMenuSub` + `DropdownMenuRadioGroup` in core-web (Chosen 2026-12-10)** | Not `LanguageSwitcher`. Stays where users know it, keyboard-accessible, shows the current choice, no search. | Library 0. core-web ~25 lines in place of 98. |

### D4. SidebarTemplate in the library

**Chosen 2026-12-10: A for D4a, D4b, D4c and D4d.**

**D4a. Name and module**

| Option | What | Cost |
|---|---|---|
| **A. `PageSidebar` at `custom/app-shell/page-sidebar` (recommended; Chosen 2026-12-10)** | Says what it is: a page's own sidebar inside the shell. It lives next to the shell whose `main` it relies on. | ~150 lines |
| B. `SectionSidebar` at `custom/section-sidebar` | Reads as unrelated to the shell, although it is built to nest in the shell's content area. | Same |
| C. Keep the name `SidebarTemplate` | "Template" says nothing about its use. | Same |

**D4b. Where it renders**

| Option | What | Cost |
|---|---|---|
| **A. Inside AppShell's content area, as the page's child (recommended; Chosen 2026-12-10)** | Pages and layouts render it as today. Its inset is `SidebarInset asChild` with a `<div>`, and its content area is a `<div>`, so the shell's content area stays the one `main`. | 0 lines beyond D4a |
| B. A new AppShell slot (`pageSidebar`) beside `main` | Server layouts can't hand an element up to the shell without a portal or context. It also touches the frame #1543 fixed. | AppShell ~+40 lines, plus a portal and context, plus tests. Rejected. |

**D4c. The item API**

| Option | What | Cost |
|---|---|---|
| **A. A flat `PageSidebarItem` (recommended; Chosen 2026-12-10)** | `{ id, label, icon?: ReactNode, href? \| onSelect?, isActive?, dataAttributes? }`, shaped like `AppShellNavAction`. No sub-items and no bare `ReactNode` items, because nobody uses them (finding 4). | ~150 lines |
| B. Port `NavItem` as it is | Keeps `childrens`, `ReactNode` items and the `action` union. | ~200 lines, carrying unused paths |

**D4d. The core-web side**

| Option | What | Cost |
|---|---|---|
| **A. Keep `@/components/sidebar-template` as a ~45-line adapter (recommended; Chosen 2026-12-10)** | Permission filter, id → `data-testid`, the `stp-0` padding hook, translated labels. Call sites pass icon elements. The import path stays, so fedmaritime-web's merge keeps working apart from icon names. Every lucide icon leaves the client bundle. | core-web ~45 lines + 6 icon call sites |
| B. An adapter that still takes icon names | No call-site edits. | Keeps `import * as Icons` in a client module, so every icon stays in the bundle (finding 6). |
| C. No adapter: call sites use `PageSidebar` and filter on the server | Removes the ABP dependency from the client. | 11 files rewritten, and the server layouts need the granted policies, which they don't fetch today. |

### D5. `BreadcrumbTitle`'s API

**Chosen 2026-12-10: A, with no shim.** core-web edits its 6 call sites and keeps no compatibility shim.
fedmaritime-web edits its ~10 call sites at its next core merge (§7).

| Option | What | Cost |
|---|---|---|
| **A. `<BreadcrumbTitle segment={id} title={name} href={…} />` (recommended; Chosen 2026-12-10, no shim)** | One segment per element, every call site's case. Primitive props keep the effect's dependencies stable. Readable in a public API. | Library ~15 lines. core-web: 6 call sites, ~1 line each. fedmaritime-web: ~10 mechanical edits at its merge. |
| B. Keep `replacements={{ find, title, href? } \| [...]}` | Drop-in: only the import changes. Arrays and `href` are carried although nobody uses them. An object prop re-runs the effect on every client re-render (harmless, since unchanged titles don't re-render). | Library ~20 lines. core-web: 6 import edits. fedmaritime-web: 0, if core-web keeps a one-line re-export at the old path. |
| C. A, plus a temporary core-web shim at `@/components/app-shell/breadcrumbs` that maps `replacements` | The library API from A; downstream merges without edits. Remove the shim once fedmaritime-web has moved. | A + ~12 lines in core-web |
