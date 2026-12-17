# RelationCanvas

Status: asked for on 2026-12-17 by the owner of the consuming app ("add it to the library and use it there"), after a
prototype there. The prototype's look is agreed: the move into the library changes nothing a person can see.

## Goal

A read-only canvas of records and how they relate: frames of cards around one root record, or frames side by side,
joined by lines. A person pans, zooms, filters, selects a card, sees what it is connected to, and opens the record.

Not a goal: editing (moving cards, drawing lines), automatic graph layout for any graph, live data.

## What exists

Nothing in the library draws relations. `StatusBoard` groups records by status, without relations. `Tree` shows one
parent per item.

## Approach

`custom/relation-canvas` on `@xyflow/react` (React Flow, MIT), pinned to an exact version: pan, zoom, pinch, keyboard,
fit and edges come from it. Alternatives:

- **SVG and our own pan and zoom:** pinch, wheel, fit, focus and culling would all be custom code.
- **`react-zoom-pan-pinch`** (installed, used by the document viewer): pan and zoom only. Edges, node measuring and
  culling would be ours.

React Flow is about 90 KB gzipped. It is a dependency of this one subpath, so only an app that imports
`custom/relation-canvas` ships it. It is new to the organisation, so its tech radar entry goes first.

## Modules

| Module | What | Server safe |
| --- | --- | --- |
| `custom/relation-canvas` | `RelationCanvas`: the canvas, filter chips, toolbar, legend and details panel | client |
| `custom/relation-canvas/graph` | the types, and the pure functions: filter, relations, layout | yes |
| `custom/relation-canvas/loading` | `RelationCanvasLoading`: the canvas's shape while its data loads | yes |

`flow`, `labels`, `nodes`, `panel` and `parts` are internal, but the exports script gives every module a subpath. Their file comments say
so.

## API

- `graph`: plain data a server page can build: `root?`, `groups`, `frames` (with their `cards`) and `links` (`from`,
  `to`). Icons are names; `icons` maps a name to a component, because a component can't cross from server to client.
- Tones follow `StatusBoard`'s names: `destructive`, `warning`, `info`, `success`, `muted` (StatusBoard also has
  `default`). `destructive` and `warning` are "needs attention".
- `view` (`selected`, `attention`, `hiddenGroups`) and `onViewChange`: the app keeps the view where it wants, usually
  the address. Without them the canvas keeps it itself, starting at `defaultView`.
- `onRefresh`, `refreshing`, `toolbarEnd` (extra toolbar content).
- `labels`: every text, optional, English by default.

## Styles

React Flow's stylesheet comes in through `relation-canvas.css`, imported inside Tailwind's `base` layer, so utilities win
and a consuming app has no layer order to set. A packed build in a consuming app has to prove it: React Flow's own rules
for `.react-flow__*` must lose to the utilities.

## Performance

- Nodes are computed once per graph, filter and selection; panning and zooming render only the toolbar's percentage.
- A frame draws 12 cards and then "Show more".
- Cards outside the view are not drawn once a canvas has more than 200 nodes (`onlyRenderVisibleElements`).
- The prototype took 6 to 8 ms for a click with 47 nodes in a production build, so selection needs no further work.
- `RelationCanvasLoading` has no state: a route can show it at once, while its data loads.

## Accessibility

- Cards, frame titles and toggles are real buttons and links, so the keyboard reaches all of them in reading order, and
  a focused card moves into view.
- React Flow's own English descriptions of nodes and lines are removed: they name keys that do nothing here, and record
  ids. The details panel lists a card's connections in words.
- A colour is never alone: each dot has its words next to it.

## Tests

- Pure functions: filter, relations, layout (moved from the prototype).
- Component: labels, selection by click and Escape, the panel and its connections, filters, controlled and uncontrolled
  view, "Show more", errors and empty frames, loading.
- React Flow says nothing of its own to a screen reader.

Jest transforms `@xyflow/*` and `d3-*`, which ship ES modules only. `src/test/helpers/react-flow.ts` has what React Flow
needs from a browser.

## Verification

The checks in `AGENTS.md`, then a packed build in the consuming app: light and dark, English and another language,
keyboard only, a small screen.
