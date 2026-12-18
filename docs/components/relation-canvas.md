# RelationCanvas

`RelationCanvas` from `@ayasofyazilim-clomerce/ui/custom/relation-canvas` draws records and how they relate: frames of
cards around one root card, or frames side by side, joined by lines. A person pans and zooms it, filters it, and selects
a card to see its details and what it is connected to. It is read only and knows nothing about where its records come
from.

It is built on [React Flow](https://reactflow.dev) (`@xyflow/react`), about 90 KB gzipped. Only a page that imports this
module loads it.

## When to use

- A record with many parts of different kinds, when the question is "what is connected to what, and what needs
  attention".
- An overview of several records side by side, each with the parts that need attention.
- Not for a list to sort, search or page: use [MasterDataGrid](master-data-grid.md). For records grouped by status and
  no relations, use [StatusBoard](status-board.md).
- Not an editor: cards can't be moved and lines can't be drawn.

## Example

The page builds the graph on the server. It is plain data, so it can cross to the client:

```tsx
// page.tsx
import type { RelationCanvasGraph } from "@ayasofyazilim-clomerce/ui/custom/relation-canvas/graph";

const graph: RelationCanvasGraph = {
  root: { id: "project", group: "project", icon: "project", title: "Project A", status: "Running", tone: "success" },
  groups: [
    { id: "people", title: "People", icon: "person" },
    { id: "tasks", title: "Tasks", icon: "task" },
  ],
  frames: [
    {
      id: "people",
      group: "people",
      title: "People",
      href: "/projects/a/people",
      side: "right",
      depth: 1,
      lane: "people",
      columns: 1,
      cards: [
        {
          id: "sam",
          group: "people",
          icon: "person",
          title: "Sam",
          status: "Active",
          tone: "success",
          facts: [{ label: "Role", value: "Writer" }],
          action: { href: "/people/sam", label: "Open record" },
        },
      ],
    },
    {
      id: "tasks",
      group: "tasks",
      title: "Late tasks",
      side: "right",
      depth: 2,
      lane: "people",
      columns: 1,
      cards: [{ id: "draft", group: "tasks", icon: "task", title: "First draft", status: "Late", tone: "destructive" }],
    },
  ],
  links: [{ from: "sam", to: "draft" }],
};

<ProjectCanvas graph={graph} />;
```

A component can't cross from server to client, so a card names its icon and a client component supplies it:

```tsx
// project-canvas.tsx
"use client";

import { FolderKanban, ListTodo, UserRound } from "lucide-react";
import { RelationCanvas } from "@ayasofyazilim-clomerce/ui/custom/relation-canvas";
import type { RelationCanvasGraph } from "@ayasofyazilim-clomerce/ui/custom/relation-canvas/graph";

const ICONS = { project: FolderKanban, person: UserRound, task: ListTodo };

export function ProjectCanvas({ graph }: { graph: RelationCanvasGraph }) {
  return (
    <div className="h-[70vh]">
      <RelationCanvas graph={graph} icons={ICONS} labels={{ canvas: "Canvas of Project A" }} />
    </div>
  );
}
```

The canvas fills its parent, so the parent needs a height.

## The graph

`@ayasofyazilim-clomerce/ui/custom/relation-canvas/graph` has the types. It has no React, so a server page can import it.

| Part | What |
| --- | --- |
| `root` | The card everything hangs off. Leave it out for frames side by side. |
| `groups` | The kinds of card. Each is a chip that switches its cards on and off, with a count of what needs attention. |
| `frames` | A titled box of cards. `side` and `depth` say which side of the root and how far from it; frames with the same `lane` are in one row; `columns` is how many cards fit next to each other. `error` replaces the cards when they could not be read. |
| `links` | A line between two cards, by id. The root is joined to the frames at depth 1 by itself. |

A card's `tone` is `destructive`, `warning`, `info`, `success` or `muted`, and `status` says the same in words.
`destructive` and `warning` are what "Needs attention" shows, with the cards they hang off.

A frame shows 12 cards and then "Show more". A selected card behind it opens its frame, whether a person or the app
selected it. Ids must be unique on the canvas.

## The view in the address

Without `view`, the canvas keeps its own state. To let a link open the same view, keep it in the address:

```tsx
const params = useSearchParams();
const view = {
  selected: params.get("focus"),
  attention: params.get("show") === "attention",
  hiddenGroups: params.get("off")?.split(",") ?? [],
};

<RelationCanvas graph={graph} view={view} onViewChange={(next) => writeToAddress(next)} />;
```

Write it with `window.history.replaceState`: a navigation would read the page's data again for each click.

## Props

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `graph` | `RelationCanvasGraph` | none | See above. Keep it the same object until the data changes (from the server, or memoised): a new one each render redraws every node. |
| `icons` | `Record<string, Component>` | none | A component for each icon name. Keep the object outside the render. A name that is not in it draws nothing. |
| `labels` | `RelationCanvasLabels` | English | Every text. Pass only what you translate. |
| `view` | `RelationCanvasView` | none | `selected`, `attention` and `hiddenGroups`. With it, the app keeps the view. |
| `defaultView` | `Partial<RelationCanvasView>` | all of it shown | Where the canvas starts when it keeps the view. |
| `onViewChange` | `(view) => void` | none | Called on every change of the view. |
| `onRefresh` | `() => void` | none | Shows a refresh button. |
| `refreshing` | `boolean` | `false` | Disables and spins the refresh button. |
| `toolbarEnd` | `ReactNode` | none | At the end of the toolbar, such as a link to the same records as a list. |
| `className` | `string` | none | On the root. |

## While the data loads

`RelationCanvasLoading` from `@ayasofyazilim-clomerce/ui/custom/relation-canvas/loading` draws the canvas's shape. It has
no state, so a route's `loading.tsx` can render it on the server. `layout="frames"` is the shape without a root, and
`label` is what a screen reader hears.

## Accessibility

- Cards, frame titles and buttons are in the tab order as they are read. A card that gets the keyboard's focus moves into
  view. Escape closes the details and puts the focus back on the card.
- Choosing a connection in the details moves the focus to the next card's title, so Escape still closes them.
- A colour always has its words next to it.
- The lines are hidden from screen readers; the details panel lists a card's connections. React Flow's own texts for
  moving nodes are left empty: nothing on this canvas moves.
- Movement follows `prefers-reduced-motion`.

What React Flow decides:

- Its pane has `role="application"`, which no prop can change. Inside it, a screen reader switches to focus mode, so
  text that takes no focus is easy to miss. A frame's error or empty text is therefore the description of the frame's
  title when it links somewhere (`href`), and the root's details list each frame with that text as its status.
- Above 200 cards and frames, the ones outside the view are not drawn, to keep the canvas fast. The keyboard then
  reaches what is in view; pan or fit to reach the rest.
- It shows a "React Flow" link in the bottom right corner, with an English label no prop can change. React Flow asks
  that it be hidden only with a React Flow Pro subscription, so the canvas leaves it.

## Styles

React Flow's stylesheet comes with the component, inside Tailwind's `base` layer. An app has nothing to import.

In a test, jsdom lacks what React Flow measures with; see
[its testing page](https://reactflow.dev/learn/advanced-use/testing). Select cards with the keyboard there, because
jsdom can't run the canvas's mouse handling.
