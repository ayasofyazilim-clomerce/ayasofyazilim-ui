# AppShell: headings inside a module's page list

**Status:** approved, 2026-12-23, with the recommended option of every decision in section 9 and the changes the independent review asked for, which are in the text below.

## 1. Goal and acceptance criteria

A module with many pages is one long list today. An app wants to put headings in it, such as "People" and "Payroll", without making the pages collapsible folders. The heading's text comes from the app, already translated.

Done when:

1. Items inside a module can name a section. The page list shows each section's items under its heading, and the items without one first.
2. The same headings show wherever those items are listed: the page list column, its sheet, the tree layout and the phone sheet.
3. A section with no visible item draws no heading, whether a permission, `pruneNav` or the filter took the items away.
4. The filter and ⌘K find items by their heading.
5. Each section is a list named by its heading for assistive technology.
6. An app that does not use the field gets the same markup as today. The existing snapshots stay unchanged.

Not in scope: collapsible sections (that is a folder), icons, badges or actions on a heading, sections in the icon rail, and breadcrumb changes.

## 2. Context

Line numbers are for `src/custom/app-shell/` at `1dee88bb`.

- `pageListGroups(entry)` (`index.tsx:1790`) wraps the current entry's items in one group. `AppShellNav` (`index.tsx:885`) draws it as a `SidebarGroup`, a `SidebarGroupLabel` and a `SidebarMenu` with `aria-labelledby` (`index.tsx:1022-1036`).
- The column and the header button's sheet both render `pageListNav()` (`index.tsx:2487`), so one change covers both.
- **A phone has no page list.** Its sheet draws the whole tree through `AppShellNav` (`index.tsx:2177-2195`), where a module is a folder and its pages are drawn by `NavFolderRow` (`index.tsx:680`). A change in `pageListGroups` alone would lose the headings on phones and in the tree layout.
- The rail draws only top-level items, with their `items` removed (`index.tsx:1869-1882`). Expanded, collapsed, peeking or pinned, it never shows a page, so it needs no change. An entry without an `href` opens `firstHref(item)` (`nav-tree.ts:100`).
- `filterItems` (`nav-tree.ts:181`) and `pruneItems` (`nav-tree.ts:16`) return items, so a section worked out from what they return cannot be empty.
- ⌘K flattens each group into entries with a `path` of folder labels (`index.tsx:1251-1294`). The path is shown, searched, and part of the value that cmdk selects by. Two entries with the same path and label highlight together.
- User shortcuts are keyed `item:<id>` and `action:<id>`, so a section cannot affect them.
- The breadcrumb is built with `walkNav` from items and their folders (`breadcrumb-trail.ts:68-84`).
- There is a precedent for a plain string heading: `AppShellCommand.group`, which `groupCommands` (`index.tsx:1217`) merges in first-seen order.

The repository has no `docs/adr/`.

## 3. Approach

### The field

```ts
/** Heading this item is listed under, among the items of its module or folder. */
section?: string;
```

```tsx
{
  id: "hr",
  label: t("Human resources"),
  items: [
    { id: "overview", href: "/hr", label: t("Overview") },
    { id: "employees", href: "/hr/employees", label: t("Employees"), section: t("People") },
    { id: "teams", href: "/hr/teams", label: t("Teams"), section: t("People") },
    { id: "payslips", href: "/hr/payslips", label: t("Payslips"), section: t("Payroll") },
  ],
}
```

```text
Human resources
  Overview
People
  Employees
  Teams
Payroll
  Payslips
```

A string is enough. An id would serve saved state, a link target or two sections with the same text, and none of these is wanted now. Items of one module are the same section when the text is the same. Spaces around the text are ignored, and an empty string or only spaces counts as no section.

**Growth path, not built now.** If an id is ever needed, it can be added without a break: an optional `sections?: { id, label }[]` on the module, where `section` matches a listed id and otherwise stays the heading's text. Until then the text is the only identity, and it changes with the language, so an app must not save state under it.

### Shapes compared

| | A. `section` on each item (recommended) | B. `sections: { id, label, items }[]` on the module | C. an item of type `heading` |
|---|---|---|---|
| Empty section | cannot happen | needs pruning | leaves a heading with nothing under it when a permission removes its items |
| Existing walkers (`walkNav`, `navHrefs`, `firstHref`, `currentEntry`, `foldersAbove`, filter, ⌘K, breadcrumb) | still see every item | all must learn a second place for items, and so must an app's own code | all must skip headings, and the filter must work out which items belong to one |
| Existing types | one optional field | one optional field and a new type | the item becomes a union, or a heading is an item without `href`, which `pruneNav` drops today |
| Repeated text | yes, on each item | no | no |
| Library code | an estimated 100 lines | an estimated 170 or more | an estimated 150 or more |

What needs no new field was checked too. A folder per section adds a toggle and an indent. A nav group per section turns each section into its own set of rail entries.

### Rules

- **Where it applies.** Among the items of one module or folder, at any depth. On a nav group's own items (the modules) it draws nothing: the group's label is already their heading, and the rail would need a second kind. ⌘K ignores it there too, for the path and for the order: both apply from the first nested level down. A folder with a `section` sits under the heading with everything in it; its children do not inherit the section.
- **Order.** Items without a section come first, then the sections in the order they are first seen, each item in its given order. Items of one section that are not consecutive are merged under one heading. An item without a section that comes after a section moves to the top, because left in place it would look like part of the section above it.
- **One order everywhere.** `firstHref` and ⌘K follow the same order, so a module without an `href` opens the first page the list shows. In ⌘K this holds while the search is empty; with a search, cmdk sorts by score. `navHrefs` and `walkNav` keep the order the app gave.
- **Filter.** A heading shows while at least one of its items does, with only those items. Typing the heading's text matches all its items, as typing a folder's name does. The module's label stays on top, also when only sectioned items match.
- **⌘K.** The section joins the path: `Human resources / People / Employees`. So the heading is searchable, and "Settings" under two sections stays two entries. An item's action follows its item: `Human resources / People / Employees / New`. The shortcut bar shows the same path. An entry stays one line; without room the path is cut first, then the separator goes, and the page's name is cut only when it alone is wider than the line. Folder entries get this too. Each label is isolated (`<bdi>`), so the labels follow the page's direction, as the breadcrumb's do; before, labels in the other direction's script ran as one text the opposite way. Saved shortcuts keep working.
- **Breadcrumb.** Not included. A section has no page, and folders and pages already give the trail.
- **Server components.** The field is a string, so it passes from a server component to a client one. The new helper is pure and goes in `nav-sections.internal.ts`, which has no `"use client"`, like `nav-tree.ts` that imports it.

### Rendering

`pageListGroups` does not change. A small `NavRows` component replaces the two `items.map(… <NavTreeRow />)` calls, in `AppShellNav` and in `NavFolderRow`.

It always returns one flat keyed array: the unsectioned rows, keyed by item id, then one `NavSection` for each section, keyed `section:<text>` (`section:People`). So a row without a section keeps its DOM node and its focus when sections appear or disappear, by the filter or a late permission. With no section the array holds the same rows as today, with no wrapper, attribute or `useId`. A section is drawn as:

```html
<li data-slot="app-shell-nav-section">
  <div data-slot="sidebar-group-label" id="x">People</div>
  <ul data-slot="sidebar-menu" aria-labelledby="x">…rows…</ul>
</li>
```

`AppShellNav` uses `NavRows` only for `placement="pageList"`. In the sidebar its rows are the modules, which draw no sections.

Details to get right:

- **The wrapper is a plain `<li>`, not `SidebarMenuItem`.** That one carries `group/menu-item`, and a row's button pads itself for any `menu-action` inside such a parent. One item with an action would then pad every row of its section.
- **The inner list is `SidebarMenu` at every depth.** `SidebarMenuSub` would add a second indent and border inside a folder.
- **`useId` is called in `NavSection`**, so an app without sections calls no new hook.
- **No heading element.** The other groups here use a `div` and a list with `aria-labelledby`; a heading level in the nav would come before the page's `h1`. Headings are not focusable, so the Tab order gains no stops.
- **Long headings wrap.** The primitive's label is a fixed 2rem row, so the section's label takes `h-auto min-h-8 py-1.5 wrap-anywhere`. An ellipsis would hide text that touch users cannot reach. The module's own label stays as it is.
- **Right-to-left.** The new classes have no left or right side, so the heading follows `dir`. The physical borders and margins the sidebar already has are not part of this change.
- **Look.** The module's small muted label in `font-normal`, with a thin line after it in `sidebar-border`, and `not-first:mt-2` between sections. When every item has a section, the module's label and the first heading are stacked, and in one style they could not be told apart (decision 4).

## 4. OSS used

| What | Where | Use |
|---|---|---|
| `SidebarGroupLabel`, `SidebarMenu` | `src/components/sidebar.tsx:820`, `:877` | the heading and the list; no change to the primitives |
| `cmdk` 1.1.1 (installed) | `src/components/command.tsx`; values built in `index.tsx:1290` | the existing `value` filter, with a longer path |
| Tailwind 4.3.5 (installed) | `node_modules/tailwindcss/dist/lib.js:12` (`wrap-anywhere`) | wrapping a long word |
| React `useId` | already used in `index.tsx:913` | the id behind `aria-labelledby` |

The primitives give a labelled group, and `AppShell` already uses them for its nav groups. They do not split a list of items into sections. **`SidebarGroup` itself is not used for a section:** separate groups in the page list would drop the module's label when only sectioned items match the filter, and a folder on a phone needs a list item, not a `div`. No new dependency.

## 5. Custom code (needs approval)

| Piece | Size | Options checked |
|---|---|---|
| `navSections(items)` in `nav-sections.internal.ts`: splits items into `{ loose, sections: { label, items }[] }` | about 20 lines | `Map.groupBy` does the grouping but is ES2024, and this library builds for ES2022 (`tsconfig.json:10`, `tsup.config.ts:59`); `groupCommands` is for commands only |
| `NavRows` and `NavSection` in `index.tsx` | about 45 lines | the sidebar primitives (section 4) |

`navSections` is not public: `scripts/exports.mjs` leaves `*.internal.ts` out of the exports.

## 6. Files

| File | Change | Lines, about |
|---|---|---|
| `src/custom/app-shell/types.ts` | `section?: string` with its comment | 10 |
| `src/custom/app-shell/nav-sections.internal.ts` | new: `navSections`, and `inSectionOrder` for `firstHref` and ⌘K | 40 |
| `src/custom/app-shell/nav-tree.ts` | the visible order in `firstHref`; the section in `itemMatches` | 10 |
| `src/custom/app-shell/index.tsx` | `NavRows`, `NavSection`, two call sites; order and path in `navCommandEntries` | 60 |
| `src/test/app-shell-nav-tree.test.ts` | the pure rules | 80 |
| `src/test/app-shell-sections.test.tsx` | new: page list, sheet, tree, phone, filter, ⌘K | 170 |
| `docs/components/app-shell.md` | the field in the item's shape; a "Sections" part after "Folders"; the filter, ⌘K and "Repeating a label" lines | 35 |

About 100 lines of library code with comments. The new module is internal, so `pnpm exports` changes nothing. `CHANGELOG.md` is written in the release PR.

## 7. Risks

- **Changed markup for apps without the field.** `NavRows` then returns only the rows. `app-shell-unchanged-markup`, `app-shell-rail-baseline` and `app-shell-tree-markup` must pass with no snapshot update.
- **Reordering surprises an app** that lists an unsectioned item last. The docs say it moves to the top, and that a page which belongs last needs a section.
- **Reordering can change the page a module opens.** A module without an `href` opens the first page its list shows, so an unsectioned item that moves to the front becomes that page. The docs, the comment on `section` and the changelog line say so.
- **Heading text is the identity.** Two sections of a module whose translations are the same become one, and anything saved under the text is lost when the language changes. The docs say both.
- **Equal names in ⌘K.** A section and an unsectioned folder with the same name, each with a page of the same name, have the same path and highlight together. The docs say so.
- **A `section` on a module draws nothing, but the sidebar filter still matches its text,** since the filter works on items without knowing their level. It acts like a keyword. Accepted and said in the docs.
- **Longer ⌘K entries.** The line is cut at its end, so a long path can hide the page's name, as a deep folder's path does today. **Checked:** at 375px, long Turkish module names and headings used up the 309px line, so the pages of one section looked the same. Fixed here, for folder entries too: the path is cut first (decision 3).
- **Extra nesting for screen readers:** a list in a list item in a list. This is the structure folders already have.

## 8. Verification

### Tests

Each test asserts the new part, so it fails without the change. The guards are marked: they pass on `main` today and pin what must not change.

`app-shell-nav-tree.test.ts`:

1. `navSections`: unsectioned first; sections in first-seen order; a split section merged; an empty string is no section.
2. `firstHref` returns the first page in that order: an unsectioned page given after a sectioned one, also through a nested folder with sections.
3. `filterNav` finds items by heading, folded (`İnsan` by `insan`), and keeps `section` on what it returns.

`app-shell-sections.test.tsx`:

4. The page list has a list named "People" with its two links, and "Overview" before it, outside any section.
5. The page list sheet shows the same.
6. The tree layout and the phone sheet show the headings inside the open module.
7. A section whose items have nothing to show (no `href`, no items) has no heading. A guard: it passes today.
8. Filter: one matching item keeps its heading and hides the other sections; typing the heading shows all its items; the module's label stays; no match shows the empty text.
9. A folder inside a section opens and closes, and its own items can have sections.
10. The section's wrapper is found first, and then an action on one row does not mark it as a `menu-item`.
11. ⌘K lists `Human resources / People / Employees`, finds it by "People", and keeps two "Settings" in two sections apart. A saved `item:employees` shortcut still fires (this last part is a guard).
12. The rail shows no heading, expanded or collapsed (a guard), and an entry without an `href` links to the first page shown, which is an unsectioned page given after a sectioned one.
13. A module's own `section` draws no heading (a guard).
14. The server HTML has the headings and hydrates without a mismatch.
15. The breadcrumb trail is the same with and without sections (a guard).
16. ⌘K ignores the `section` of a top-level module, for its path and its order (a guard).
17. ⌘K lists an item's action as `Human resources / People / Employees / New`.
18. An unsectioned row keeps its DOM node and its focus when the sections beside it appear and disappear.
19. ⌘K and the shortcut bar have the path and the name in separate boxes, folder entries included, with the same text as before.
20. A heading's style differs from the module's label.
21. A section is trimmed, in the lists and in the ⌘K path; one of only spaces draws nothing.
22. `firstHref` gives the same page for a nav that is not pruned.

### Commands

The checks in `AGENTS.md`: install, `pnpm lint`, `pnpm type-check`, `pnpm test`, `pnpm build`, gitleaks.

### In a browser

Light and dark; the column, the sheet between 768px and the fold, and a phone; a module where every item has a section; a two-line heading and one very long word; `dir="rtl"`; the rail collapsed, peeking and pinned next to a sectioned page list; Tab order; a screen reader reading "People, list, 2 items" or its equivalent.

### Review

A plan review before code and an independent review of the final head, as for other shell changes.

### Proposed changelog lines

Under **Added**:

- `AppShell`: `section` on a nav item puts it under that heading among the items of its module or folder, in the page list, the tree and the phone sheet. Items without one come first, and the items of one section are listed together even when they are apart in `nav`, so an entry without an `href` can open another page than before once its items use sections. The sidebar filter and ⌘K find items by the heading, and ⌘K shows it in the item's path. Nothing changes without it. See `docs/components/app-shell.md`. (#PR)

Under **Changed**:

- `AppShell`: a ⌘K entry that doesn't fit its line cuts its path first and keeps its name, also for pages in folders and in the shortcut bar. Before, the end of the line was cut, so a long path hid the name. (#PR)

## 9. Decisions

1. **API shape.**
   - **`section?: string` on each item (recommended).** Smallest, and an empty section cannot exist.
   - A list of groups on the module: no repeated text, but every walker changes.
   - A heading item: leaves headings without items after permission filtering.
2. **Items of a section that are apart, and unsectioned items after a section.**
   - **Merge, unsectioned first (recommended).** One heading per section, and a late item never looks like part of the section above it.
   - Keep the given order and start a new group at each change: no reordering, but headings repeat and a late item needs a separator.
3. **⌘K.**
   - **Section in the path (recommended).** Searchable, and equal names stay apart.
   - Section as a search term only: shorter lines, but two equal names in one module highlight together.
   - **After the browser check:** the path and the name are separate boxes on the line, and the path is cut first.
4. **Look when every item has a section.**
   - **Keep the module's label above the first heading (recommended).** It is the only visible name in the page list. Confirm with a screenshot in the PR.
   - Give section headings their own style, if the two labels look alike in the browser.
   - **After the browser check:** they looked alike, so the heading has its own style and the module's label stays as it is. `font-normal` alone was too slight, and no difference at all in a font without a medium weight, so a line in `sidebar-border` follows the heading. The text keeps its colour: 7.5:1 in light and 8.7:1 in dark.
