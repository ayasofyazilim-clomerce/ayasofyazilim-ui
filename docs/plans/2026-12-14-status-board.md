# StatusBoard: records in columns by status

## Goal

A board view for a list whose records have a status, next to the list's table:

- one column per status, each with its title, its total count and a coloured dot;
- the column's first cards, each a link to its record, an empty state and "Show more";
- each column can load on its own, with a loading state of its own;
- no drag and drop: a status changes on the record, where a step can ask for a note or a date first;
- texts as props with English defaults.

Acceptance:

- Light and dark through the theme tokens; scrolls sideways at phone width instead of squeezing the columns.
- Works from a server page: every part takes children, no function props.

## Context

- The app that needs it shows two status lists (four statuses each) as a table or a board. The custom code was
  approved in its screen plan on 2026-12-14, with the board built in this library.
- Nothing in the library groups cards by status today. `MasterDataGrid` is a table; `MonthCalendar` groups by day.

## Approach

One module, `src/custom/status-board.tsx`, with parts to compose (as `Timeline` does):

1. `StatusBoard`: a CSS grid with one auto column per child, at least 16rem wide, scrolling sideways.
2. `StatusBoardColumn`: a `section` named by its heading, with the dot, the title and the count.
3. `StatusBoardCards` and `StatusBoardCard`: a list of cards; a card with `href` is a `next/link`, or the app's own
   element with `asChild`.
4. `StatusBoardEmpty`, `StatusBoardMore` (a link or a button with a loading state) and `StatusBoardColumnLoading`
   (skeleton cards, for a `Suspense` fallback).

## OSS used

| Need | From |
| --- | --- |
| Buttons, spinner, skeletons | `components/button`, `components/spinner`, `components/skeleton` |
| Links | `next/link`, as `month-calendar` and `tab-layout` use it |
| `asChild` | `radix-ui` `Slot`, as `timeline` uses it |

## Custom code

| Piece | Size | Why not OSS |
| --- | --- | --- |
| Board, column, card and loading parts | ~300 lines | Kanban libraries (dnd-kit boards, react-trello) are built around drag and drop, which this board leaves out on purpose; without it, a board is a few cards in columns made from the library's primitives |

## Files

- Add `src/custom/status-board.tsx`, `src/test/status-board.test.tsx`, `docs/components/status-board.md`.
- Change `package.json` (the exports maps, from `pnpm exports`) and `README.md` (the docs link).

## Risks

| Risk | Likelihood | Handling |
| --- | --- | --- |
| Four columns are too narrow on a phone | high | 16rem minimum per column and sideways scroll |
| A card's long content makes a long link name | medium | the docs ask for short card content |
| An app needs drag and drop later | low | out of scope; a separate decision with dnd-kit |

## Verification

`pnpm lint`, `pnpm type-check`, `pnpm test`, `pnpm build`; tests for names and headings, the count's text, cards as
links, plain cards and `asChild`, empty state, "Show more" as a link, a button and loading, the loading column, tones
from theme tokens, and texts passed in. Checked in the consuming app in light and dark, at desktop and phone width,
when it adopts the board.

## Decisions

| Decision | Options | Cost |
| --- | --- | --- |
| Where the board lives | **A. this library** (approved) · B. the app first, moved later | A: one PR here and a release |
| API | **A. parts with children** (server-friendly, like `Timeline`) · B. one component with `items` and `renderItem` | A: more parts; B: a function prop a server page can't pass |
