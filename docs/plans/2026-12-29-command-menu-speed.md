# AppShell: a fast Ctrl+K menu with a large nav

Status: approved and reviewed on 2026-12-29.

## Goal

Opening the menu and typing in it stay quick with thousands of nav entries. Stay as they are: matches on group, folder and
section names and on `keywords`; equal labels in two places stay two entries; `commands` groups; shortcut recording and
firing; arrow keys, Home, End; Ctrl+K. No change for apps beyond one new optional label.

## Cause

`AppShellCommandMenu` mounted a row for every entry; with every key cmdk 1.1.1 scored all of them, sorted the DOM nodes, and
every row read the store. Measured before the change (production build, headless Chromium, a nav where the search word
matches about 80% of the entries):

| Entries | Open   | One key         |
| ------- | ------ | --------------- |
| 200     | 0.19 s | 0.04 to 0.05 s  |
| 2,000   | 1.7 s  | 0.44 to 0.60 s  |
| 10,000  | 8.2 s  | 2.2 to 3.0 s    |

## Options

|                                     | What the user sees                                                     | Own code                                       | Risk                                                            |
| ----------------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------- | --------------------------------------------------------------- |
| **A. Draw the best 50 (chosen)**    | The list ends with "Showing 50 of 1,569. Type to narrow the list."     | about 60 to 100 lines                          | low: cmdk keeps the keyboard and the roles                       |
| B. Draw only the rows in view       | All matches can be scrolled                                            | about 150 to 200 lines, `@tanstack/react-virtual` | higher: cmdk's arrows, Home, End and selection need own code |

## Design

1. `CommandDialog` takes an optional `shouldFilter`, passed to `Command`; the menu passes `false` and scores with cmdk's
   exported `defaultFilter` over the same values and keywords: the same matches and scores. The order of ties is not claimed
   to be the same.
2. No `useDeferredValue`: cmdk picks the first row once, when the text changes, so rows that arrive later would leave nothing
   selected and a quick Enter would open the wrong entry. The rows are computed from the typed text itself.
3. The search text and the scoring live in a component inside `CommandDialog`: nothing is built while closed, a reopened menu
   starts empty, and a key does not re-render the shell.
4. The best 50 nav entries are chosen by score, then drawn group by group in the nav's order, sorted by score inside each
   group (stable sort, ties in nav order). The first row can differ from before when the first group's best match is not among
   the 50.
5. The limit counts nav entries only. All `commands` before typing, and all matching ones during a search, come after them.
6. The label is a function, `commandMore?: (shown, total) => string`. Its `role="status"` line, outside the listbox, is mounted
   while the menu is open and the nav has more entries than the limit, and is empty when every match is drawn.
7. The shortcut bar keeps its map of all entries, keyed by the trimmed value, as cmdk trims it.
8. The menu lives in its own `*.internal.tsx` file, moved first without a behaviour change.

## Verification

Tests for each point under "Goal", the limit and the line; the same measurement before and after with the real menu; Chromium
light and dark at 375 and 1280; checks and CI. A real screen reader is not available.

## For consumers

The whole nav can no longer be scrolled in the menu, End goes to the last drawn row, and an app's test that expects every
entry in the open menu fails above 50 entries.
