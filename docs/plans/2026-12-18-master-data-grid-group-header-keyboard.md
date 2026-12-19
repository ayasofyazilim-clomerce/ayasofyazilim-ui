# MasterDataGrid: group headers with the keyboard

## 1. Goal

A person who uses only a keyboard, or a screen reader, can open and fold every group of a grouped `MasterDataGrid`.

Acceptance criteria:

- Tab reaches each group header. Enter and Space open or fold it.
- A screen reader hears the group's name and whether it is open: "Category A (5), button, collapsed".
- The group without a value (shown with a minus icon) has a name too, which the app can translate.
- The toggle that `hideGroupParentRows` draws on a parent row says whether it is open and names its group. It no longer
  has the fixed English names "Expand" and "Collapse".
- An app can give its own header text (`renderGroupLabel`) and still get the same button. Headers drawn with
  `groupFallbackRenderer` behave exactly as before.
- A click works as before. Clicking anywhere on the header row opens or folds the group, and clicking the group
  checkbox does not.
- Nothing else looks different, apart from a focus ring on the focused header.

No issue: this closes a known limit of the grouping work (`docs/plans/2026-12-17-master-data-grid-group-selection.md`).

## 2. Context

- Today, `src/custom/master-data-grid/components/table/table-body-renderer.tsx:231-266` draws the default header as a
  `<tr>` with an `onClick`. It has no button and no `aria-expanded`, so Tab skips it.
- `table-body-renderer.tsx:163-178` draws the parent row's toggle (`hideGroupParentRows`). It is a `Button` with
  `aria-label` set to the fixed English "Collapse" or "Expand" and no `aria-expanded`. That breaks the rule "Text comes
  in as props", and every parent row's toggle has the same name.
- `table-body-renderer.tsx:221-225` shows only a `MinusCircle` icon for the group without a value. lucide-react 1.14
  hides icons from screen readers (`Icon.mjs:36`, `aria-hidden` when there is no label), so that header has no name.
- The tree toggle (`components/table/tree-cell.tsx`) already uses the pattern this plan follows: a real `button` with
  `aria-expanded`.
- Accessibility guidance consulted (modern-web-guidance, `accessibility`):
  - Prefer a native `<button>`, and don't put an interactive role on a structural element such as a `<tr>`.
  - Show the open or folded state with `aria-expanded`, and don't repeat that state in the name.
  - Don't give controls with different effects the same name.
  - Include the visible text in the name.
  - Use `:focus-visible` for the focus ring.
- How apps use custom headers today. These are two apps outside this repository, so they are not named here.
  - One app's `groupFallbackRenderer` draws text and an arrow, with no button.
  - Another app's `groupFallbackRenderer` draws its own toggle `Button` that calls `toggle`.

## 3. Approach

1. **Default header.** Inside the header cell, wrap the arrow, the label and the count in
   `<button type="button" aria-expanded={isExpanded}>`.
   - The button fills the cell, so the header looks the same.
   - The `<tr>` keeps its `onClick`, so a click in the indent still works.
   - The button stops its own click from reaching the row, so a click calls `toggle` and `grouping.onExpandedChange`
     once.
   - Enter and Space come from the native button, so there's no key handler.
   - Focus ring: `outline-hidden focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50`. These
     are the same tokens `Button` uses. The ring is inset so the table's scroll box doesn't clip it.
     `outline-hidden` keeps an outline in Windows high-contrast mode.
2. **The group without a value.** Next to the minus icon, add hidden text that screen readers read
   (`sr-only`), taken from a new optional resource `table.noGroupValue` (English default "No value").
   - The header button reads "No value (3)".
   - The group checkbox's name becomes "Select group No value". Today it is "Select group" with nothing after it.
3. **Parent-row toggle (`hideGroupParentRows`).** Add `type="button"` and `aria-expanded`.
   - Its name becomes the group's label, the same text a default header would show: the `groupLabelField` value,
     otherwise the group value.
   - The fixed "Expand" and "Collapse" go away. No new text is needed.
4. **Your own header (D1: option D).**
   - Add `grouping.renderGroupLabel({ groupValue, subRows, subRowCount, isExpanded, depth })`. It returns only what
     the header says, in place of the default label and count.
   - The library draws the same button and arrow around it as in step 1, so a custom header can be used from the
     keyboard without any extra work.
   - It must not hold buttons or links, because it sits inside a button.
   - When both options are set, it wins over `groupFallbackRenderer`.
   - `groupFallbackRenderer` keeps working exactly as today, without the library's button, and is marked
     `@deprecated`. The docs show how to make an existing one keyboard-ready: a `button` with
     `aria-expanded={isExpanded}` whose click calls `toggle` and stops propagation.
5. **Docs.**
   - Add a "Keyboard" point to "Grouping (`grouping`)".
   - Rewrite "Your own header" around `renderGroupLabel`.
   - Add `table.noGroupValue` to the optional resources in `default-resources.ts`.
6. **Tests first.** The new tests must fail on `main`. Then make the change and update the two tests that pin today's
   markup.

## 4. OSS used

| What | Where from |
| --- | --- |
| Native `<button>`: focus, Enter and Space | HTML. No library needed |
| `aria-expanded` | WAI-ARIA 1.2, as in the modern-web-guidance `accessibility` guide |
| `row.getIsExpanded()`, `row.getToggleExpandedHandler()` | `@tanstack/table-core@8.21.3`, `build/lib/features/RowExpanding.d.ts:26,32` |
| Focus ring, `sr-only`, `outline-hidden`, `ring-inset` | Tailwind CSS 4.3.5 utilities with the theme token `ring`. `outline-hidden` "preserv[es] the outline in forced colors mode" (tailwindcss.com/docs/outline-style) |
| Resource lookup with English default | the grid's own `getTranslations` and `DEFAULT_MASTER_DATA_GRID_RESOURCES` |

`react-aria-components` 1.22 has a `Tree` and a `Table`. Using either would mean rewriting the grid's body. That's too
big for one header, and it would clash with the editable cells.

## 5. Custom code

| Piece | Size | Why no OSS fits |
| --- | --- | --- |
| The header button in the default group header and around `renderGroupLabel`: markup and the click that stops at the button | about 35 lines in `table-body-renderer.tsx` | It's a native element with two attributes. Options checked: the repo's `Button` adds fixed sizes and centering that would need overriding; react-aria `Button`/`Disclosure` adds nothing a native button lacks here; a full treegrid needs a rewrite (see 4) |
| Hidden "No value" text and the parent-row toggle's name and state | about 10 lines | Wiring of existing resources and attributes |

Each piece needs your approval with the plan.

## 6. Files

| File | Change |
| --- | --- |
| `src/custom/master-data-grid/components/table/table-body-renderer.tsx` | the header button, the parent-row toggle, the hidden "No value" text |
| `src/custom/master-data-grid/default-resources.ts` | `table.noGroupValue: "No value"`, listed with the optional keys |
| `src/custom/master-data-grid/types.ts` | `GroupingConfig.renderGroupLabel`; `@deprecated` on `groupFallbackRenderer` |
| `src/custom/master-data-grid/components/master-data-grid.tsx` | pass `renderGroupLabel` to the body |
| `docs/components/master-data-grid.md` | "Keyboard" point; "Your own header" |
| `src/test/master-data-grid-group-header-keyboard.test.tsx` | new |
| `src/test/master-data-grid-characterization-grouping.test.tsx` | the parent-row toggle is found by its group label, not "Collapse" |
| `src/test/master-data-grid-unchanged-markup.test.tsx` | the "grouping" snapshot: the parent-row toggle's new attributes |

No new dependency and no new export, so there's no `pnpm exports` change.

## 7. Risks

| Risk | Likelihood | Handling |
| --- | --- | --- |
| An app's test finds the parent-row toggle by the name "Expand" or "Collapse" | low: no test in a local copy of the one app known to use `hideGroupParentRows` looks for those names, though that copy may be out of date | the release PR's changelog says so under **Changed** |
| An app's test reads a header's text or name | low | the text gains a space, `A (3)` for `A(3)`; the group without a value gets the hidden name "No value", also in its checkbox's name. The release PR's changelog lists both under **Changed** |
| The header looks different | low | the button has no fixed height, so the row keeps its 36px (a 36px button made it 37px under the row's border), and it adds only a focus ring. Row heights measured in the browser against main, light and dark |
| A click toggles twice (button and row) | caught by a test | the button stops its click; a test counts `onExpandedChange` calls |
| A click on the group checkbox folds the group | caught by a test | unchanged: its wrapper already stops the click |
| Many groups mean many Tab stops | certain, by design | this is the standard pattern for a table. Arrow keys between rows would need a treegrid; listed under "Not done" |
| Security, data, cost | none | markup only; nothing is fetched or stored |
| Rollback | — | revert the PR; nothing else depends on it |

Not done here: a treegrid with arrow keys, and `<tbody>` groups with `scope="rowgroup"` headers. Sub-groups of
different groups that share a value and a count share a name too (`y (1)` under A and under B); telling them apart
would mean naming the parent in each. Virtualized grids are
unchanged, because they draw no group headers.

## 8. Verification

- Checks: `pnpm lint`, `pnpm type-check`, `pnpm test`, `pnpm build`, `gitleaks git --redact --no-banner .`.
- Tests: Tab reaches the header; Enter opens and Space folds; `aria-expanded` follows; the button's name is the
  label and count; the no-value group has a name with the default text and with `t`; one click means one
  `onExpandedChange`; the checkbox comes before the header in Tab order and does not fold the group; the parent-row
  toggle has `aria-expanded` and the group's name; nested groups work; a custom header follows D1.
- The real flow: a production build of a small Next.js test app in the in-app Chromium.
  - Tab through the headers and use Enter and Space.
  - Check light and dark, with the default English text and with `t` passed in.
  - Read the accessibility tree for the name and the expanded state.
- Not verifiable here: a real screen reader (NVDA, VoiceOver) and browsers other than Chromium.
- Review: self-review, then a fresh `core:verifier` on the final head.

## 9. Decisions

**D1. Your own header (`groupFallbackRenderer`).** Decided: option D. The person asked for "the best option for
future projects to use".

| Option | What happens | Cost | Risk |
| --- | --- | --- | --- |
| **D. New `renderGroupLabel` inside the library's button; `groupFallbackRenderer` unchanged and deprecated (chosen)** | New projects get the keyboard by default; existing apps keep working | about 20 lines and one new option | none for existing apps; the deprecated option is removed later in a minor release with a **Changed** entry |
| A. Leave it to the app | The library doesn't change custom headers; the docs show the 5-line button pattern | 0 lines in the library; every app has to remember the button | none for existing apps, but the gap returns in every new app that forgets |
| B. Wrap it in the library's button | The text-only custom header gets the keyboard for free | about 5 lines | the app whose custom header has its own button gets a button inside a button: invalid HTML and a hydration error in Next.js until that app drops its button. This is a breaking change, so it needs a minor version |
| C. Opt-in `grouping.headerButton` that wraps custom headers | Apps choose | about 10 lines and a new option | none, but it adds API that only one app needs |

**D2. The parent-row toggle's name.** Decided by the guidance, so this is not a question: use the group's label with
`aria-expanded`. Keeping "Expand"/"Collapse" as translatable texts would leave every toggle with the same name and
repeat the state in the name.
