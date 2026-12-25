import * as React from "react";
import { act, render, waitFor } from "@testing-library/react";
import { getViewportForBounds } from "@xyflow/react";
import { RelationCanvas } from "@ayasofyazilim-clomerce/ui/custom/relation-canvas";
import type { RelationCanvasGraph } from "@ayasofyazilim-clomerce/ui/custom/relation-canvas/graph";
import { mockReactFlow, setCanvasSize } from "./helpers/react-flow";

beforeAll(() => {
  mockReactFlow();
  window.matchMedia = ((query: string) => ({
    matches: query.includes("reduce"),
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
});

beforeEach(() => setCanvasSize(1200, 800));

/** A root with one frame of 3 by 3 cards to its right: 1450 by 268 px. */
const graph: RelationCanvasGraph = {
  root: { id: "r", group: "a", title: "Root", status: "ok", tone: "success" },
  groups: [{ id: "a", title: "A" }],
  frames: [
    {
      id: "f",
      group: "a",
      title: "F",
      side: "right",
      depth: 1,
      lane: "a",
      columns: 4,
      cards: Array.from({ length: 9 }, (_, i) => ({
        id: `c${i}`,
        group: "a",
        title: `Card ${i}`,
        status: "ok",
        tone: "success" as const,
      })),
    },
  ],
  links: [],
};

const transform = (container: HTMLElement) =>
  container.querySelector<HTMLElement>(".react-flow__viewport")?.style
    .transform;

const shown = ({ x, y, zoom }: { x: number; y: number; zoom: number }) =>
  `translate(${x}px,${y}px) scale(${zoom})`;

/** React Flow's own fit, as `fitView` worked it out. */
const everything = (width: number, height: number) =>
  shown(
    getViewportForBounds(
      { x: 0, y: -134, width: 1450, height: 268 },
      width,
      height,
      0.15,
      1,
      { top: 60, bottom: 64, left: 20, right: 20 },
    ),
  );

describe("RelationCanvas's opening view", () => {
  it("fits everything on a wide canvas", async () => {
    const { container } = render(<RelationCanvas graph={graph} />);
    await waitFor(() =>
      expect(transform(container)).toBe(everything(1200, 800)),
    );
  });

  it("fits everything once a canvas mounted hidden is shown", async () => {
    setCanvasSize(0, 0);
    const { container } = render(
      <React.StrictMode>
        <RelationCanvas graph={graph} />
      </React.StrictMode>,
    );
    await act(() => new Promise((done) => setTimeout(done, 50)));
    act(() => setCanvasSize(1000, 700));
    await waitFor(() =>
      expect(transform(container)).toBe(everything(1000, 700)),
    );
  });
});
