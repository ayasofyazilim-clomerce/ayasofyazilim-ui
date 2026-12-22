# Page notes: select the whole control, and small replay fixes

Status: approved with changes by an independent review that built and measured it in Edge; the changes are in the text
below. Read on `main` at `21b9fc61` (0.18.0). No issue: follow-up of #1326 and #1331.

## 1. Goal

Pointing at the text, icon or badge of a tab or a button makes a note about that tab or button, so the replay finds it
again. The replay says nothing untrue about a note it cannot show, and stays cheap on a hidden pane.

Acceptance criteria:

- **A.** On a control that qualifies (3.1), the hover outline, a click, a click made by the keyboard and the picker's
  Left/Right steps all give the control itself. Its anchor has `testId: { inside: false, unique: true }`, and
  `findAnchor` finds it on the unchanged page.
- **A.** Anywhere else a hover, a click and a picker step give the same element as today. Child in the note box is the
  exception: it goes toward the clicked point everywhere (D2). The stored format and `findAnchor` do not change.
- **A.** What can be selected today stays selectable, except the inner link of a control that is not a button: with the
  keyboard alone the picker goes to the control, and Down goes to its first child. So a link that
  comes after a text or an icon in the control (an element with `role="link"` too) is not reached with the keyboard
  alone; the pointer and Child reach it.
- **B.** With 5,000 elements in a `visibility: hidden` pane, the search for visible content runs at most once per pane
  per 200 ms, however many notes and redraws there are.
- **B.** The default `missing` text is true both when the element is gone and when `findAnchor` is not sure.

## 2. Context

- **Why a picked part is lost.** `findAnchor` uses a test id only when it is the element's own (`ownTestIdOf`). Else it
  needs an id, a naming selector or `nameUnique`. A `path` has no name and no text, so it never gets `nameUnique`
  (`saysNothing`), and neither does a `span` inside a `span` (`insideSameRole`). A lone `span` with unique text, or the
  tab's inner link itself, can be found today, so not every part is lost.
- **Four ways in** (`page-notes-overlay.tsx`): hover (`:887`), click (`:928`), keyboard click (`eventElement`, `:927`)
  and three calls of `focusablesOf` for the picker (`:1094`, `:1103`, `:1120`).
- **The picker cannot only change the result of a step.** `stepIn` treats an element inside the current one as
  "after" it. From the tab, Right would land on the inner link, become the tab again, and never move on.
- **`drawsAny`** (`page-notes-marks.tsx:177`) reads the style of every element in a pane that is not drawn itself. The
  replay asks for each area mark, twice more for the current note (status and bar placement), on every redraw.
- **`missing`** is also shown for a target that is found but hidden or scrolled out of its list (`statusOf`).

## 3. Approach

### 3.1 Part A: the rule

`wholeControlOf(element, options)` in `lib/page-control.internal` (not a public export) answers the control, or
`element` unchanged:

1. **Walk up** from `element` itself, through open shadow roots to their hosts, to the first element with a test id
   (`testIdAttribute`, default `data-testid`). An empty one counts as none.
2. **Stop on the way**, and answer `element`, at anything without a test id that a person operates by itself: one of the
   roles in 3a, or anything `FOCUSABLE_SELECTOR` matches **except a link**. A link is let through only when the control's
   role is not `button`: in `<div role="button">Title <a>More</a></div>` the link does something else than the button,
   so More stays selectable.
3. The element with the test id is the control only if all of these hold, cheapest first:
   - a. its role is `tab`, `button`, `option`, `switch`, `checkbox`, `radio`, `menuitem`, `menuitemcheckbox` or
     `menuitemradio`. Not `link`;
   - b. at most one element inside it matches `FOCUSABLE_SELECTOR`, drawn or not;
   - c. it holds no heading, list, table, menu or grid, by tag or role (D1);
   - d. it is not private and not inside a field (`isPrivate`, `isInsideValueHolder`): `describeElement` would store no
     test id for it;
   - e. it is drawn and has a box, as `parentPick` asks: else there is nothing to outline or find;
   - f. its test id is usable (`usableTestId`) and on this element only, counted as `testIdOf` does: in the document,
     without the tool's own interface.

If the nearest test id fails a check, the walk does not go on above it: a control further up is not what was pointed at.

**Step 2 is new compared with the prototyped rule.** Without it, a focusable tab with a Close button inside holds one
focusable element and qualifies. Pointing at Close would then select the tab, and the keyboard could no longer reach
Close. A link is let through because a tab, option or menu item often uses one to do its own work.

When the element with the test id is the element itself, the answer is the element whatever the checks say, so none runs.

`pickableAt` and `focusablesOf` keep their behaviour: they are public, and "what is under the pointer" is still needed.

### 3.2 Part A: the overlay

- Hover, click and keyboard click pass their element through `wholeControlOf`, and so do the picker's two `firstInView`
  calls. All get the same `describeOptions`.
- Left and Right step through `focusablesOf()` until the control changes: `stepIn` again while the control of what it
  answers is still the one that is outlined.
- "3 of 12" counts controls, not raw elements: `[...new Set(focusablesOf().map(…))]`. A control that is in the list
  itself costs no page query (3.1), so this stays cheap.
- Up, Down, Parent, Child, and Enter on what is outlined are **not** promoted: else Child would jump straight back.
- **Child in the note box goes toward the point that was clicked** (D2). Today `onChild` calls `childPick` without a
  point, so it only ever takes the first child: a badge after the label could not be reached. `childPick` already takes
  a point; the draft remembers it, from the corner of the clicked element, so a scroll does not move it. A keyboard pick has none and works as today.

### 3.3 Part A: points checked

| Point | Answer |
| --- | --- |
| Hover flicker | Less than today: the outline stays put while the pointer crosses the tab's text, icon and padding. It ignores the pointer, so it cannot feed back. 3b counts undrawn elements too, so a button shown only on `:hover` does not switch the answer. |
| Cost of a pointer move | Already limited to one look per frame. The page-wide test id query (3f) runs last, only over a control that passed the rest. |
| Cost of a key press | The list is made as today. A page query is needed only for a focusable element inside a control with a test id, not for the control itself. The review measured 17 ms at 5,000 elements with 200 controls without that shortcut. |
| Shadow roots | A part inside a web-component icon gives the control around it. A control inside a shadow tree does not qualify: a page query cannot see its test id. Focusable elements in shadow trees below the control are not counted; pointing at one still selects it (step 2). What is slotted into a host with an open shadow tree is not promoted: `childPick` goes into the shadow tree, so Child could not reach it again. |
| Iframes | No change: the page's listeners do not hear events inside one, and the `iframe` element is what is picked. |
| Disabled controls | The library's `Button` is `pointer-events: none` when it is disabled, so the pointer finds what is behind it and only the keyboard picker reaches it. That is the same on `main`. A disabled `TabLayout` tab is the other way round: the pointer selects it whole, and the keyboard does not reach it, as it holds nothing focusable. |
| Announcements | The picker says `tab "Orders", 3 of 12` instead of `link "Orders", 3 of 12`. The numbers are exact: the count drops where a control and its link were both listed. No new texts. |
| Private parts | A control around a private badge can be selected; its name reads `[hidden]` there, as with Parent today. A picture of it is refused, as for any area that touches a private region. |
| No test id | Left out, and right for now (D3): without one the note would rest on the name, so finding it again is not certain. The picker already lands on such a button itself. |

### 3.4 Part B: the hidden pane

In `drawsAny`:

1. A pane that is itself `content-visibility: hidden` draws nothing inside: answer `false` before any search. Its area
   mark now goes away. One line with `computedStyleOf`.
2. A drawn pane answers `true` at once, as today, and is never remembered.
3. Otherwise search, and keep the answer for that pane for 200 ms by `performance.now()`, which a change of the
   computer's clock does not move (a `WeakMap` in the module). That is less than the
   400 ms at which the replay and the overlay redraw a quiet page, so a mark is at most one redraw late.

**Why not once per redraw:** its cost. One search is about 10 ms at 5,000 elements, so once per redraw is still 10 ms on
every scroll frame. Kept for 200 ms, that is about 5% of the time.

The check of `content-visibility` on the pane itself is worth its line: without it, a pane that draws nothing keeps the
mark of an area.

**Not worth code:** visible content that exists only inside a shadow root of a hidden pane. It is rare, and the result
is a missing mark, never a wrong one. It becomes a line under Known limits.

### 3.5 Part B: the text

`missing` becomes: **"This can't be shown on the page right now. The page map in the item may show where it was."** It is
true for an element that is gone, hidden, scrolled away or not certain, and "may" because a note on something small is
not always on the map. The key does not change. The comment on `missing` in `PageNotesReplayLabels`
(`page-notes-replay.tsx:67`, "For a note that is not on the page now") is corrected with it.

## 4. OSS used

Nothing new. Reused from this library: `roleOf`, `isPrivate`, `isInsideValueHolder`, `computedStyleOf` and `reading`
(`lib/accessible-name`), `childPick`'s point (`lib/page-picker.ts:164`). Checked and not used:

- **react-aria 3.53.1** (installed through `react-aria-components`) has `isFocusable`. It can be imported, but from a
  private path that is not part of its documented API, so a patch release may move it.
- **radix-ui** and **Testing Library** have nothing that goes from a part to its control.
- **`Element.checkVisibility()`** (https://developer.mozilla.org/docs/Web/API/Element/checkVisibility) is documented for
  one element and its ancestors, not for descendants, so the search would stay; jsdom does not have it.

## 5. Custom code (needs approval)

| Piece | Size | Why no library |
| --- | --- | --- |
| `wholeControlOf` in `lib/page-control.internal` (no public export) | about 45 lines | the rule is about this tool's own anchors |
| `lib/page-identifiers.internal`: what `lib/page-anchors` already has for "usable test id" and "on this element only", moved so that both use one meaning | moved, not new | the same |
| The 200 ms memory and the `content-visibility` check in `page-notes-marks` | about 12 lines | lodash `throttle` keeps one answer, not one per pane |

## 6. Files

**PR 1, `fix(page-notes): select the whole control a person points at`** (this branch, with this plan)

| File | Change |
| --- | --- |
| `src/lib/page-control.internal.ts` | the rule, and `FOCUSABLE_SELECTOR` with the two helpers it shares with `page-picker` |
| `src/lib/page-identifiers.internal.ts` | moved out of `page-anchors`, which exports the same names as before |
| `src/lib/page-anchors.ts`, `src/lib/page-picker.ts` | import what moved |
| `src/custom/page-notes-overlay.tsx` | 3.2 |
| `src/test/page-control.test.tsx`, `src/test/page-notes-whole-control.test.tsx` | tests below |
| `docs/components/feedback-select-tool.md` | what Element selects, Child, and "put test ids on tabs and buttons" |
| `docs/components/tab-layout.md`, `src/custom/tab-layout.tsx` (comment) | what a note on a part of a tab is about now |

`scripts/exports.mjs` skips `*.internal.ts`, so the exports map does not change.

**PR 2, `fix(page-notes-replay): search a hidden pane less often and say what is true of a note it cannot show`** (its own
branch)

| File | Change |
| --- | --- |
| `src/custom/page-notes-marks.tsx` | 3.4 |
| `src/custom/page-notes-replay.tsx` | the default text and the comment on `missing` |
| `src/test/page-notes-replay.test.tsx` | tests below; the title "says it is not on the page" |
| `docs/components/page-notes-replay.md` | line 64 and line 85 (the text); line 80: an area in a `visibility: hidden` pane keeps its mark while something in the pane is visible; Known limits: the shadow root |

**Two PRs:** they share no source file, and the first changes what people select, so it deserves its own review and
revert. They can merge in either order. `feedback-launcher.md` needs no change: it does not describe element picking.

## 7. Risks

| Risk | Handling |
| --- | --- |
| A note about "the badge" is marked on the whole tab | The outline and the heading show it before the note is written; Child goes toward the badge. On a `TabLayout` tab that takes three presses (link, text, badge), and a note on the badge itself is still not found again: both are in the docs |
| A card that is a button, with no heading or list, is taken whole | Accepted; Child goes to its parts |
| An icon library that puts its own test id on the `svg` stops the walk, so the part is stored as today | Known limit in the docs; no worse than now |
| The rule and `describeElement` drift apart | A test describes every promoted element and finds it again |
| A mark in a hidden pane appears or goes up to one redraw late | 200 ms is under the 400 ms timer |

Rollback: revert either PR. No stored data changes, and notes made in between stay readable.

## 8. Verification

**Tests, PR 1:**

- The main fixture is the real `TabLayout` with `testId`, icon and badge, and its disabled form. Fail on `main`, in the
  overlay:
  - the text, icon and badge of the tab: hover names the tab, and a click stores its own test id; the same for a
    disabled tab;
  - the round trip: a note made by a click on the badge is found after the label and the count have changed;
  - an icon button's `path`; a keyboard click on the inner link; a custom `testIdAttribute`;
  - Right goes to the tab, and Right again goes on to the next control, with exact numbers;
  - Child goes to the badge that was clicked.
- A guard that passes on `main` too: Down and then Enter selects the child, not the tab.
- For the rule, one case per condition, each failing when that condition is taken out: Close in a focusable tab (pointer
  and keyboard), the link in a `role="button"` (pointer and keyboard), a link with a test id, two focusable elements, a
  heading, private, inside a field, no box, a generated test id, an empty test id, a repeated test id, a control in a
  shadow tree.
- Every promoted element: `describeElement`, then `findAnchor`, gives the same element.

**Tests, PR 2** (each fails on `main`):

- With fake timers, an area note in a `visibility: hidden` pane with 200 elements: ten redraws make one search, and a
  redraw after 200 ms searches again, so a pane whose content has become visible gets its mark.
- A pane that is `content-visibility: hidden` itself has no area mark (the file's `getComputedStyle` proxy).
- A second element with the same test id: the status reads the new default, checked as literal text.

**In Edge**, with the real tool and replay, light and dark, English and passed-in labels:

- Tab with link, icon and badge; icon button; option, switch and menu item; a tab with Close; a card with a heading and
  one without; a web-component icon; disabled native and `aria-disabled` buttons. Make the note, reload, replay.
- Cross a tab slowly: the outline does not move. Walk the page by keyboard: every control is reached once,
  except a disabled `TabLayout` tab, which holds nothing focusable (as on `main`).
- Pages of 5,000 and 20,000 elements: time per pointer frame and per key press, before and after. Target: under 2 ms
  more per pointer frame.
- The hidden pane with one and ten area notes at 5,000 elements, against the 50 ms and 217 ms measured before.
- What can be selected with the pointer, Parent and Child, and with the keyboard alone, against `main`.

Then the checks in `AGENTS.md`, and an independent verifier on this plan and on each final head.

## 9. What consumers notice

- People selecting a tab or button get all of it. Notes sent before behave as before.
- An app that translates `missing` keeps its own text, which may still say "not on the page": it should update it. A
  test that pins the English default changes.

CHANGELOG lines, for the release PR:

- **Changed:** The select tool selects the whole tab, button, option, switch, checkbox, radio or menu item when a person
  points at its text, icon or badge and it has a test id of its own that is on no other element. Before, the note was
  about the inner part, and Show on page often could not find it again. Child in the note box now goes toward the point
  that was clicked, on every element. Stored notes do not change.
- **Changed:** `PageNotesReplay`: the default `missing` text is "This can't be shown on the page right now. The page map
  in the item may show where it was.", since it also shows for a note that cannot be found with certainty. Apps that translate
  it should check their text.
- **Fixed:** `PageNotesReplay` and the select tool no longer slow down scrolling when an area note is in a large
  `visibility: hidden` pane, and an area in a pane that is `content-visibility: hidden` has no mark.

## 10. Decisions

All decided as recommended: D1 A, D2 A, D3 A, D4 A. D5 has its own text, below.

**D1. Controls that hold a heading, list, table, menu or grid.**

- **A. Skip them (recommended).** They are containers whose parts mean something alone, and a heading in a card can
  often be found by its name already. It also keeps a menu item from swallowing its submenu. A paragraph does not count:
  many simple options use `<p>` for their text.
- B. Take them whole. One rule fewer, but a note about a card's heading is marked on the whole card.

**D2. Child in the note box.**

- **A. Toward the clicked point (recommended).** About five lines, and it makes "Child still reaches the badge" true.
- B. As it is: only the first child, so a badge after the label can no longer be noted by itself.

**D3. Controls without a test id.**

- **A. Leave them out (recommended).** The promise "selected whole means found again" stays exact. An app gains it by
  adding a test id.
- B. Include those with a unique name. Helps icon buttons in more apps, but changes what is stored on every page; it
  should be measured first, as its own change.

**D4. Links and select triggers (`combobox`) with a test id.**

- **A. Leave them out (recommended).** A link often wraps a whole card or row. A `combobox` can wrap its input and its
  options; its trigger's inner text is part of a field today, and that needs its own look at privacy.
- B. Add one or both now, with their own measurements.

**D5. The text.**

- **Decided: "This can't be shown on the page right now. The page map in the item may show where it was."**
- Not taken: "This could not be found on the page. …": wrong for a target that is found but hidden or scrolled away.

**Not in scope, noted:** the select tool's `gone` label ("no longer on the page") also shows for a target that is only
hidden (a closed tab). The same kind of wording fix could follow.
