# TreeSelect: tick several leaves in a category tree

## 1. Goal

A form field where a person ticks several leaves in a tree of groups. The app holds the value: a list of leaf ids. Two
fields fit side by side, and one search box above them can filter both.

```
[ Search reasons...                                          ]   the screen's own box

Return reasons          3 chosen      Refund reasons       0 chosen
v Delivery              2 chosen      > Price
    [x] Arrived late                  > Service
    [ ] Box damaged
        The outer box was torn or wet
    [x] Wrong depot
> Product               1 chosen
```

Acceptance criteria:

- Nodes nest to any depth. Only leaves can be ticked. A group row only opens and closes.
- A leaf that is chosen and disabled shows as checked, can be unticked, and then can't be ticked again.
- What is out of sight (filtered out, in a closed group, or not in the tree at all) stays in the value.
- The search text can come from outside, and the built-in search box can be left out.
- A search keeps the parents of its matches. Clearing it brings back the open and closed groups as they were.
- One search over two fields is announced once.
- Works with the keyboard, a screen reader, at 375 px, and in light and dark. Every text is a prop with an English
  default. Each leaf has a test id.
- No existing component changes. No new dependency.

Out of scope: check boxes on groups (§3.4), opening from a field, loading children on demand, windowed rows.

### What the app team confirmed

| Point | Answer |
| --- | --- |
| Place | Always visible in the form |
| Search | One box above both trees filters both at once |
| Groups | No check box; a group only opens and closes |
| Count | The screen draws "n chosen" in each tree's header. A count on group rows is optional |
| Size (estimate) | A few dozen leaves per tree, a handful of top groups, any depth. A tree can be taller than the screen |

## 2. Context

Read at `92b5b090`. Installed: `radix-ui` 1.8.1 (checkbox 1.4.1, collapsible 1.2.1), `@headless-tree/core` 1.8.0,
`react-aria-components` 1.22.1 with `react-aria` 3.53.1.

- `src/custom/checkbox-tree.tsx` keeps its own state, takes one root node, ticks whole groups, and leaves all markup to
  the caller.
- `src/custom/tree.tsx` styles a headless-tree tree and has no check boxes.
- `src/custom/multi-select.tsx` sets the conventions followed here: `searchPlaceholder` ("Search..."), `emptyText`
  ("No results found."), and test ids `id`, `${id}_search` and `${id}_${value}`.
- `MultiSelect` and `Combobox` have no `name` prop, so TreeSelect gets none. `FormControl` passes `id`,
  `aria-describedby` and `aria-invalid` to its child (`src/components/form.tsx:279-296`), so TreeSelect takes those.
- `foldNavText` (`src/custom/app-shell/nav-tree.ts:163`) already folds case, accents and the Turkish I. Tests cover it.

## 3. Approach

### 3.1 What to build on, now that groups can't be ticked

A tree widget earned its cost when the group row was itself a check box. Now the field is check boxes under headings
that open and close: two standard patterns with parts we already ship.

| | **A. `Collapsible` and `Checkbox` in nested lists (recommended)** | B. headless-tree through our `Tree` | C. React Aria `Tree` |
| --- | --- | --- | --- |
| Pattern | [Disclosure](https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/) with [check boxes in a labelled group](https://www.w3.org/WAI/ARIA/apg/patterns/checkbox/) | [Tree view](https://www.w3.org/WAI/ARIA/apg/patterns/treeview/) | `treegrid` (`useTree.mjs:17`) |
| Group row | a real `button` with `aria-expanded` | a `treeitem` with no checked state | a `row` |
| Leaf | a real check box with a `label` | a `treeitem` with `aria-checked` | a `row` with `aria-selected` |
| Keys | the browser's and Radix's; none of ours | arrows included; Space and Enter ours | included |
| Tab stops | one per open row | one per tree | one per tree |
| Focused row stays in view | the browser does it | through the browser, as rows take real focus | not checked |
| Server render, and focus while filtering | nothing special | both need workarounds: rows are built in an effect, and a filtered-out row takes the only tab stop with it | not checked |
| Group check boxes later | a check box beside the button, where `mixed` is standard | a click on the row changes its meaning | its selection has no mixed state |
| Custom code (estimates) | ~230 lines | ~300 lines | ~300 lines |

**A** is the smallest, and every control in it is one that people and screen readers already know.

**The price of A is Tab.** With every group open, a keyboard user tabs through every leaf, a few dozen per tree, to get
past it. Disabled leaves that aren't chosen are tab stops too (§3.6). That is how any long list of check boxes works, bar
the disabled ones. Groups start closed, and the search shortens the list. If the
app team needs one tab stop per tree, B is the choice (D1).

**What B would have to say.** The APG wants neither `aria-selected` nor `aria-checked` on nodes that can't be selected.
So groups would have only `aria-expanded`, and leaves `aria-checked`. We found no source for how each screen reader
reads such a tree, so B would need that tested by hand first. A avoids the question.

It is a new module. `CheckboxTree` ticks groups and has another API that consumers use; it stays as it is.

### 3.2 Structure

```
div role="group"                       the field: name, description, id
  InputGroup > input type="search"     only with the built-in box
  ul role="list"
    li > Collapsible
      button aria-expanded             chevron, "Delivery", "2 chosen"
      ul role="list"                   named "Delivery"
        li > Checkbox + Label          "Arrived late", its description
  p                                    the empty text
  span role="status"                   only with the built-in box
```

Each row is drawn by a small recursive component. The field holds which groups are open and passes `open` and
`onOpenChange` to each `Collapsible`.

Element ids come from `useId` in each row, never from node ids: two fields can hold the same leaf ids, and an id with a
space would break `aria-labelledby` and `aria-describedby`. Node ids appear only in the value and in test ids.

Two Radix behaviours need care. They come from reading its source, so the first step proves them with a test:

| Behaviour | Handling |
| --- | --- |
| On a form reset, each `Checkbox` in the form that changed since it appeared calls `onCheckedChange` with its first state (`react-checkbox/dist/index.mjs:89-97`). Several calls in a row, all from the same old value, would send wrong values | Toggle from `onClick`, not `onCheckedChange`. A reset then changes nothing by itself: the value is the app's |
| A `Checkbox` in a form adds a hidden, absolutely placed input (`:201-296`). A click on a leaf that can't change would still fire a click on it, and the input can stretch a scroll area | `preventDefault()` in that leaf's `onClick`, which Radix honours; the row is `relative` |

### 3.3 The rules

**Leaves.** A leaf is disabled when it, or any group above it, is disabled.

| Leaf | A click or Space |
| --- | --- |
| Enabled | Ticks or unticks |
| Disabled, not chosen | Nothing |
| Disabled, chosen | Unticks. After that it is disabled and not chosen |
| Any, with `disabled` on the whole field | Nothing, also for a chosen one |

**Groups**

| Case | Result |
| --- | --- |
| Click, Enter or Space | Opens or closes. The value never changes |
| Disabled group, or a disabled field | Still opens and closes, so the choices in it can be read |
| Count | The chosen leaves in it, at any depth, disabled and filtered-out ones included. Hidden at 0, and with `showGroupCount={false}` |
| Empty group (`children: []`), or a group of empty groups | Not shown. It is never a leaf |

The count is on by default: it is the only sign that a closed group holds a choice.

**The value**

| Case | Result |
| --- | --- |
| A chosen leaf that is filtered out or in a closed group | Stays |
| An id not in the tree, or the id of a group | Stays, in its place. Not shown, not in a group's count |
| Order | Existing ids keep their order; a newly ticked leaf goes last |
| Duplicate ids in `value` | One tick. The next change sends each id once |
| Nothing changes | `onValueChange` is not called |
| Two toggles before `value` updates | Both start from the same old value, so the second wins. Normal for a controlled value |
| The same id on two nodes | Not supported: ids are unique in the whole tree, groups included. React warns about repeated keys in development, and a search can leave stale rows on screen |

The docs say two things about this:

- Update `value` at once and save afterwards. Waiting for the server before updating it loses quick clicks.
- `value.length` in the screen's header also counts ids that the tree lacks.

### 3.4 Check boxes on groups: left out

Settled. They were asked for as an option that can be off; nobody has asked for them on.

| | **Leave out (chosen)** | Build the option, off by default |
| --- | --- | --- |
| Now | nothing | about 60 lines and 8 tests that no screen uses |
| Rules | none | three to settle with no user to ask: chosen-and-disabled leaves when a group is unticked, hidden leaves during a search, and when a group is mixed |
| Later | a new optional prop | no change |

Adding them later breaks nothing: `groupCheckbox?: boolean`, default `false`, puts a `Checkbox` before the group's
button. The value stays a list of leaf ids. Three choices made now keep that open:

- group ids never enter the value;
- the group row is a button that only opens and closes, so a check box beside it doesn't change what a click does;
- `labels` is partial, so new texts are optional.

### 3.5 Search

**Matching**

- A node matches when its label or its description contains the text, both folded with `foldNavText`: "istanbul" finds
  "İstanbul", "isik" finds "IŞIK" and "ışık", "cafe" finds "Café". The cost: "ı" and "i" count as the same letter.
- It filters from the first character. "The search text" below is the text trimmed and folded. When that is empty, there
  is no search.
- A matching leaf shows with its parents. A matching group shows with everything in it, as in the sidebar's filter.

**Who holds the text**

| Use | Props |
| --- | --- |
| The field's own box (default) | none |
| The field's own box, text held by the app | `search`, `onSearchChange` |
| One box for several fields | `search` and `showSearch={false}` on each |

Hiding the box is a prop of its own. Hiding it whenever `search` is passed would surprise an app that only stores the
text.

**Open and closed groups**

- During a search every shown group is open. A person can close one; it opens again when the search text changes. A
  space added at the end, or "Late" typed over "late", is not a change.
- The groups opened before the search are kept apart, so clearing it brings them back exactly. A leaf ticked during the
  search may then be in a closed group; the group's count shows it.
- It works the same when the text comes from outside: the groups closed during a search are stored with the search text.

**Who announces the result**

Two fields that each announce "3 results" after one keystroke would talk over each other. So the rule is: **the owner of
the box announces.**

- With the built-in box, the field has one polite `role="status"` line: "3 results", or the empty text.
- With `showSearch={false}`, the field has no live region. The empty text is shown but not announced.
- The screen announces one total, with a small exported function that uses the same matching:

```tsx
const found =
  countTreeSelectMatches(returnReasons, search) +
  countTreeSelectMatches(refundReasons, search);
const results = found === 1 ? "1 result" : `${found} results`;

<p role="status" className="sr-only">
  {foldNavText(search.trim()) ? results : ""}
</p>;
```

`foldNavText` comes from `custom/app-shell/nav-tree`. With it the screen decides "no search" exactly as the field does.

**Focus.** The field never moves the focus itself. While a person types, the focus is in the box, and rows can come and
go. But if the row that has the focus is removed, the browser drops the focus to the page's `body`. That can happen when:

- an outside box passes its text on with a delay, and the person has already tabbed into the tree;
- new `nodes` arrive without that row;
- the app changes the text by itself.

The docs say to pass the text without a delay. Filtering a few dozen leaves needs none.

### 3.6 Accessibility contract

| Element | Contract |
| --- | --- |
| Field | `role="group"`, named by the caller's `aria-labelledby` or `aria-label`, with `aria-describedby`. This tells two fields side by side apart |
| Search box | `type="search"`, named by `searchPlaceholder`. Enter does not submit the form |
| Group row | `button` with `aria-expanded`, and `aria-controls` while open. Name: "Delivery 2 chosen", with a real space in the text between label and count. A gap made with CSS only would read "Delivery2 chosen" |
| A group's children | `ul role="list"` named by the group, so the group and the number of items can be read out. `role="list"` is explicit because Safari drops it from an unstyled list |
| Leaf | `role="checkbox"` with `aria-checked`, named by its `Label`. The description is its `aria-describedby`. With `renderLeaf`, everything it draws is the name |
| Disabled leaf | `aria-disabled="true"`, not the `disabled` attribute: unticking a chosen-and-disabled leaf must not drop the focus. Until then that leaf is not `aria-disabled`, because it still works |
| Disabled field | The check boxes get the real `disabled` attribute, so nobody tabs through a list that can't change |
| Error | A red frame, and the message through `aria-describedby`. ARIA 1.2 deprecates `aria-invalid` as a global attribute, so it isn't put on the group |

| Key | Does |
| --- | --- |
| Tab, Shift+Tab | The next or previous shown row, in reading order |
| Space | On a leaf, ticks or unticks. On a group, opens or closes |
| Enter | On a group, opens or closes. On a leaf, nothing, and it doesn't submit the form (Radix) |

There are no arrow keys: this is not a tree widget, and it doesn't say it is one.

### 3.7 A tree taller than the screen

- **Default: the page scrolls.** No height limit. On a phone, scroll areas inside a scrolling page trap the thumb.
- **Own scroll area: opt in** with a height in `className`, such as `max-h-96`. The search box stays and the list scrolls.
- The browser scrolls a focused row into view in both cases. The list has a little padding, so its edge doesn't cut off
  the focus ring.
- Under a sticky page header, the app sets `scroll-padding-top` on the page, or the header can cover the focused row.
  The docs say so.

### 3.8 Props

```ts
export type TreeSelectNode = {
  /** Unique in the whole tree, groups included. */
  id: string;
  label: string;
  description?: string;
  /** On a group, disables every leaf under it. */
  disabled?: boolean;
  /** Present on a group, absent on a leaf. */
  children?: TreeSelectNode[];
};

export type TreeSelectLabels = {
  /** A group's count. Default: `${count} chosen` */
  chosen: (count: number) => string;
  /** Announced by the built-in search box; counts leaves. Default: "1 result", `${count} results` */
  results: (count: number) => string;
};

export type TreeSelectLeafState = {
  checked: boolean;
  /** A click does nothing. */
  disabled: boolean;
  /** Chosen, but the leaf or a group above it is disabled: once unticked, it can't be ticked again. */
  onlyUncheck: boolean;
};

export type TreeSelectProps = {
  nodes: TreeSelectNode[];
  /** Ids of the chosen leaves. */
  value: string[];
  onValueChange: (value: string[]) => void;
  /** The search text, when the app holds it. */
  search?: string;
  onSearchChange?: (search: string) => void;
  /** Draws the built-in search box. Default: true */
  showSearch?: boolean;
  /** Default: "Search..." */
  searchPlaceholder?: string;
  /** Default: "No results found." */
  emptyText?: string;
  /** Groups open at first: all, none, or these ids. Default: false */
  defaultExpanded?: boolean | string[];
  /** Default: true */
  showGroupCount?: boolean;
  /** Replaces a leaf's label and description. No links or buttons inside. */
  renderLeaf?: (
    leaf: TreeSelectNode,
    state: TreeSelectLeafState
  ) => React.ReactNode;
  labels?: Partial<TreeSelectLabels>;
  /** Default: false */
  disabled?: boolean;
  /** Also the prefix of the test ids. */
  id?: string;
  className?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
};

/** How many leaves a search shows; all of them for an empty search. */
export function countTreeSelectMatches(
  nodes: TreeSelectNode[],
  search: string
): number;
```

- `expand` and `collapse` from the request are gone: the group is one button with its own label, and `aria-expanded`
  says open or closed in the screen reader's language.
- A chosen-and-disabled leaf looks like any ticked leaf. The library can't know why it is disabled (switched off, a
  permission, a disabled group), so it says nothing. `state.onlyUncheck` lets the screen say it in its own words.
- For that leaf `state.disabled` is `false`, because a click still unticks it. With `disabled` on the whole field it is
  the other way round: `disabled` is `true` and `onlyUncheck` is `false`.
- Test ids: `id` on the field, `${id}_search`, and `${id}_${nodeId}` on each leaf's check box and each group's button.
  Without an `id` there are none.
- A `<label htmlFor>` can't name a group. The docs show `aria-labelledby`, also inside `FormControl`.

### 3.9 Look

Theme tokens only. Long texts wrap. Rows are at least 36 px high, and the whole label is the click target. 16 px of
indent per level.

`Checkbox` and `Label` style only the `disabled` attribute. The field adds the same look for `aria-disabled` through
`className`: `aria-disabled:` classes on the check box and `peer-aria-disabled:` classes on the label.

## 4. OSS used

| Need | From |
| --- | --- |
| Open and close, `aria-expanded`, `aria-controls` | `Collapsible` (`src/components/collapsible.tsx`), Radix 1.2.1 `dist/index.mjs:57-86` |
| Check box, Space, no submit on Enter | `Checkbox` (`src/components/checkbox.tsx`), Radix 1.4.1 `dist/index.mjs:98-126` |
| Leaf label | `Label` (`src/components/label.tsx`) |
| Search box | `InputGroup` (`src/components/input-group.tsx`) |
| Search text, held here or by the app | `useControllableState` (`src/hooks/use-controllable-state.ts`) |
| Text folding | `foldNavText` (`src/custom/app-shell/nav-tree.ts:163`), imported as it is |
| Icons | `lucide-react` |

## 5. Custom code (each piece needs approval)

Sizes are estimates: about 230 lines in all.

| Piece | Size | Options checked |
| --- | --- | --- |
| Pure rules: the next value, "disabled here or above", counts, leaving out empty groups | ~40 lines | headless-tree's `checkboxesFeature` ignores disabled items and adds ids without checking for duplicates (`checkboxes/feature.ts:153-173`) |
| Search filter that keeps parents, and `countTreeSelectMatches` | ~30 lines | headless-tree's `searchFeature` hides nothing; `filterNav` does the same job but is typed for sidebar items (`href`, `items`) |
| The component: state, the recursive row, the status line | ~160 lines | composed of the parts in §4; no keyboard or focus code, apart from Enter in the search box |

## 6. Files

| File | Change |
| --- | --- |
| `src/custom/tree-select.tsx` | new: the component, its types, `countTreeSelectMatches` |
| `src/custom/tree-select.internal.ts` | new: the pure rules and the filter. `*.internal.ts` gets no export (`scripts/exports.mjs:38`) |
| `package.json` | the export maps, from `pnpm exports` |
| `src/test/tree-select-rules.test.ts`, `src/test/tree-select.test.tsx` | new |
| `docs/components/tree-select.md` | new: when to use it or `MultiSelect`, `CheckboxTree` or `Tree`; an example; one search box over two fields, its text passed without a delay; props; the rules, with updating `value` at once; `onlyUncheck` with an example text; keys; tall trees |
| `README.md` | a link under "Component docs" |

The changelog line goes in the PR body, for the release PR.

## 7. Risks

| Risk | Handling |
| --- | --- |
| Many tab stops when every group is open | Groups start closed; the search shortens the list; D1 |
| A Radix update changes the reset or hidden input behaviour | A test for each |
| One click removes a chosen-and-disabled leaf for good | As requested. `onlyUncheck` lets the screen say so on the row, and the app can offer its own undo |
| The focused row is removed and the focus falls to `body` | Pass the text without a delay (§3.5) |
| An app hides the box and forgets to announce the result | The docs example for one search box has the status line in it |
| Deep levels at 375 px leave little room | Small indent and wrapping; checked at five levels |

Rollback: remove the module and its export. Nothing else uses it.

## 8. Verification

### Tests

`tree-select-rules.test.ts`:

1. ticks and unticks an enabled leaf
2. does nothing for a disabled leaf that isn't chosen
3. unticks a chosen-and-disabled leaf, and doesn't tick it again
4. a disabled group disables leaves two levels down
5. keeps ids that are not in the tree, and group ids, in their place
6. keeps the order, adds a new id last, and sends a duplicate id once
7. counts a group's chosen leaves at any depth, disabled ones included
8. leaves out empty groups and groups of empty groups
9. search matches the label and the description, and keeps the parents
10. search keeps everything inside a matching group
11. search folds İ, I, ı, i and accents, ignores spaces around the text, and is off when nothing is left
12. `countTreeSelectMatches` counts the shown leaves, and all of them without a search

`tree-select.test.tsx`:

1. renders the open rows on the server
2. names the field, the search box, each group's list and each check box
3. groups have `aria-expanded` and no checked state; the button's `textContent` is "Delivery 2 chosen", with the space
4. a click, Enter and Space on a group open and close it, and never call `onValueChange`
5. a click on the box or the label, and Space, call `onValueChange` once
6. does not change what is checked until `value` changes
7. a disabled leaf takes focus, is `aria-disabled` and doesn't toggle, also inside a form
8. unticking a chosen-and-disabled leaf keeps the focus and makes it `aria-disabled`, without a `disabled` attribute
9. a form reset never calls `onValueChange`
10. Enter in the search box or on a leaf doesn't submit a form that has a submit button, and doesn't call
    `onValueChange`
11. a chosen leaf stays in the value when it is filtered out and when its group is closed
12. shows the group count, hides it at 0 and with `showGroupCount={false}`
13. clearing the search brings back the open and closed groups, with the built-in box and from outside
14. a group closed during a search opens again when the search text changes, and stays closed when only a space or the
    case changes
15. `search` and `onSearchChange` control the built-in box
16. `showSearch={false}` draws no box and no live region, and still shows the empty text
17. one outside box filters two fields, and only one status line is on the page
18. the built-in box announces "1 result", "3 results" and the empty text
19. a change to `search` from outside doesn't move the focus from the outside box
20. new `nodes` show at once; `defaultExpanded` as `true`, `false` and a list, also when the nodes arrive later
21. `disabled` blocks every leaf; opening groups and searching still work
22. every default text is English, and every one can be replaced
23. `renderLeaf` replaces the content and names the check box; `onlyUncheck` is true for a chosen leaf that is disabled
    itself or by a group above it, and false once unticked, for an enabled leaf, and in a disabled field
24. test ids with an `id`, and none without
25. passes on the form props, also inside `FormControl`
26. two fields with the same leaf ids, one id with a space: no element id appears twice, and each label, description and
    list name reaches its own row
27. Tab never reaches a leaf in a closed group or a filtered-out row

### In a real browser

In a small Next.js app with the packed library, two fields side by side under one search box:

- 375 px and desktop: five levels, long labels and descriptions, no sideways scroll.
- Light and dark: checked, disabled, chosen-and-disabled, focus ring, error state.
- Keyboard only: search, Tab through both fields, tick, the form's submit and reset.
- A tree taller than the screen: page scroll, a height in `className`, and a sticky header. The focused row stays in view.
- English defaults and passed-in Turkish labels. No hydration warnings.
- The group button's computed name in the accessibility tree is "Delivery 2 chosen". jsdom can hide a missing space.
- **By a person:** NVDA with Chrome or Firefox, and VoiceOver or TalkBack on a phone. Listen for the group and its count,
  the level, the disabled rows, and one announcement per search.

Then the checks in `AGENTS.md`, and an independent review of the final head.

## 9. Decisions

Settled: no check boxes on groups (§3.4, follows from the request), and the name `TreeSelect` (the request's working
name). In some other libraries that name is a field that opens a tree, so the docs' first line says this one is always
visible.

Also settled: D1, option A, approved by the maintainer.

**D1. The base, and the custom code in §5.**

| Option | What it means |
| --- | --- |
| **A. `Collapsible` and `Checkbox` (recommended)** | Standard controls, about 230 lines, almost no keyboard code of our own. Tab goes through every shown row |
| B. headless-tree through our `Tree` | One tab stop per tree and arrow keys; about 300 lines, workarounds for server render and focus, and screen reader behaviour to test by hand first |
