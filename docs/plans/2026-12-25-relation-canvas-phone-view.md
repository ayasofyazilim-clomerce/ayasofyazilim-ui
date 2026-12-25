# RelationCanvas: a readable opening view on a narrow canvas

## Problem
The canvas opens with `fitView` over the whole graph (`minZoom` 0.15). On a phone-wide canvas no card can be read.
No prop or ref lets an app set the opening view.

## One rule
One function decides the view, used by all four places that set it today (the `fitView` prop, `fit`, the
shape-change effect through `fit`, and `reveal`). The pure part is in `flow.ts` (marked internal: `flow` is already a public subpath; no new module).

Constants: `NARROW_CANVAS = 640` (the canvas area's own width, from its box), `READABLE_ZOOM = 0.9`
(a 256 px card is 230 px, so it fits 320 px; 14 px text is about 12.6 px).

`openingView(layout, shown, size, padding, selectedId)`:
1. `size.width >= NARROW_CANVAS`: fit all, as today.
2. Narrow, and the zoom that fits all (React Flow's `getViewportForBounds`) is at least `READABLE_ZOOM`: fit all.
3. Narrow otherwise: `READABLE_ZOOM`, centred on the anchor.

Anchor, first that exists among the cards that are drawn:
1. the selected card;
2. the first `destructive` frame card, else the first `warning` one (graph frame order; never the root);
3. the root;
4. the first card, else the first frame (frames that only say "none" or an error).

**A change from the request's order** (attention before the root): a frame starts 108 px right of or left of the
root. At 390 px, centred on the root at 0.9, the nearest frame begins at x = 411, so the screen shows the root and
two line stubs, nothing else. A card that needs attention has its frame around it.

With the details panel at the bottom (window below `md`) and a selected card, the card is placed above the panel
in the free area (the panel's measured height is the bottom padding), not in the middle, where the panel would cover it. `reveal` uses the same placement
when the canvas is narrow.

## When the view moves
| What happens | Wide (unchanged) | Narrow |
| --- | --- | --- |
| Opens | fit all | rule above, without animation |
| "Show all" button | fit all | **fit all** (the one tap; not the rule) |
| Filter or group chip | fit all | rule above; a selected card that the filter removed is skipped, the next anchor is used |
| "Show more" / "Show fewer" | fit all | the toggled frame's title stays where it is on screen; zoom unchanged |
| Card selected or focused | `reveal` | `reveal`, above the panel |
| Width changes (rotation, resize) | nothing, as today | see below |

Width change: the rule runs again only if the old or the new width is narrow **and** the person has not moved the
view since the canvas last set it (no drag, pinch, wheel, zoom button or "show all"). Otherwise nothing moves.
Height-only changes (a phone browser's address bar) never move it.

So "Show all" is its own action: it always fits everything, on any width.

## Test first
`src/test/relation-canvas.test.tsx` (the existing React Flow jsdom helper, with a narrow box) and unit tests of the
pure function:
- wide: same view as today;
- narrow and large: zoom 0.9, centred on each anchor in order; with a root and with frames only;
- narrow and small: fit all;
- narrow: "show all" fits all; a chip applies the rule again; "Show more" keeps the frame in place;
- width change before and after the person has moved the view.

## Also
- `docs/components/relation-canvas.md`: a "On a narrow canvas" section with the table above.
- Changelog line for the PR body: "`RelationCanvas`: a canvas narrower than 640 px opens at a readable zoom on the
  selected card, what needs attention or the root, instead of fitting everything; "Show all" still does."
- Browser check at 320, 390 and wide; light and dark; left-to-right and right-to-left; root and frames only;
  keyboard focus. Made-up data only.
- No new prop, export or dependency.

## Not covered
A phone held sideways is usually wider than 640 px and still fits all.

## Changes after review (these win over the text above)
- **One call for every case:** `getViewportForBounds(bounds, width, height, minZoom, maxZoom, padding)`. Fit all: all
  bounds, 0.15 to 1. Anchor: the card's bounds, 0.9 to 0.9, bottom padding = the panel's measured height plus margin.
  `reveal`'s visibility test uses the same free area. An anchor that is a frame is aligned by its title, top left.
- **Opening:** drop the `fitView` prop and `onInit`. One effect, when `flow.viewportInitialized` and the store's width
  is above 0, sets the view without duration, then shows the canvas. Also fixes a wide canvas mounted hidden (tab,
  dialog). Own commit, test and changelog line. Otherwise a wide canvas keeps exactly today's view (recorded in a
  test first).
- **"Show more" holds the frame's title, "Show fewer" holds the toggle button.** `toggleFrame` records the frame and
  the held point; a layout effect on `layout` moves the view (also for a frame opened by the selection).
- **`showFrame`, narrow:** zoom 0.9, the frame's title at the top of the free area.
- **Keyboard focus:** frame titles and "Show more" buttons move into view on `:focus-visible`, as cards do.
- **"The person has moved the view":** drag, pinch, wheel, double click (`onMoveStart` with an event), the zoom
  buttons, "Show all", `showFrame` and a focus-driven `reveal`.
- **Data changes** (new frames from a refresh) run the rule only while the person has not moved the view; chips and
  filters always do. Width-change moves are not animated.
- **Narrow canvas in a wide window:** the side panel only when the window is `md` and the canvas at least 640 px; the
  same condition for panel, chips, toolbar and the room the panel takes.
- **Tests:** the jsdom helper gets a settable size and a resize trigger (jsdom measures 100 px); existing tests are
  wide. Cases: wide numbers from before; 639/640; size 0 then shown; StrictMode; selected card filtered out; attention
  card behind "Show more"; destructive root; "Show fewer"; height-only change; `showFrame`; focus on a frame title.
- **Docs notes:** above 200 nodes, off-screen cards are not in the page (keyboard); after "Show all", tapping a card
  keeps the small zoom.
- **Not covered:** a phone held sideways, when the canvas is 640 px or wider.
