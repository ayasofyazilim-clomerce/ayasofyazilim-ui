import * as React from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import {
  RelationCanvas,
  type RelationCanvasProps,
  type RelationCanvasView,
} from "@ayasofyazilim-clomerce/ui/custom/relation-canvas";
import type {
  RelationCanvasCard,
  RelationCanvasGraph,
} from "@ayasofyazilim-clomerce/ui/custom/relation-canvas/graph";
import { RelationCanvasLoading } from "@ayasofyazilim-clomerce/ui/custom/relation-canvas/loading";
import { mockReactFlow } from "./helpers/react-flow";

beforeAll(() => {
  mockReactFlow();
  window.matchMedia = ((query: string) => ({
    matches: query.includes("reduce"),
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
});

const person = (id: string, title: string): RelationCanvasCard => ({
  id,
  group: "people",
  title,
  icon: "person",
  status: "Active",
  tone: "success",
  facts: [{ label: "Role", value: "Writer" }],
  action: { href: `/people/${id}`, label: "Open record" },
});

const graph: RelationCanvasGraph = {
  root: {
    id: "project",
    group: "project",
    title: "Project A",
    status: "Running",
    tone: "success",
  },
  groups: [
    { id: "people", title: "People", icon: "person" },
    { id: "tasks", title: "Tasks" },
  ],
  frames: [
    {
      id: "people",
      group: "people",
      title: "People on it",
      side: "right",
      depth: 1,
      lane: "people",
      columns: 1,
      href: "/people",
      cards: [person("ada", "Ada"), person("bob", "Bob")],
    },
    {
      id: "tasks",
      group: "tasks",
      title: "Late tasks",
      side: "right",
      depth: 2,
      lane: "people",
      columns: 1,
      cards: [
        {
          id: "draft",
          group: "tasks",
          title: "First draft",
          status: "Late",
          tone: "destructive",
        },
      ],
    },
  ],
  links: [{ from: "ada", to: "draft" }],
};

const PersonIcon = ({ className }: { className?: string }) => (
  <svg className={className} data-testid="person-icon" />
);

function Sized(props: Partial<RelationCanvasProps>) {
  return (
    <div style={{ width: 1200, height: 800 }}>
      <RelationCanvas
        graph={graph}
        icons={{ person: PersonIcon }}
        {...props}
      />
    </div>
  );
}

/**
 * Presses a button on the canvas with the keyboard: d3, which pans the canvas,
 * can't handle jsdom's mouse events.
 */
async function press(user: UserEvent, button: HTMLElement) {
  button.focus();
  await user.keyboard("{Enter}");
}

/** The button of a card on the canvas; the details panel has its own buttons. */
function findCard(title: string) {
  return screen
    .getAllByRole("button")
    .find(
      (button) =>
        button.dataset.slot === "relation-canvas-card" &&
        within(button).queryByTitle(title),
    );
}
function cardButton(title: string) {
  const card = findCard(title);
  if (!card) throw new Error(`No card ${title}`);
  return card;
}
const isDimmed = (title: string) =>
  cardButton(title).hasAttribute("data-dimmed");

describe("RelationCanvas", () => {
  it("draws the root, the frames, their cards and the lines between them", async () => {
    const { container } = render(<Sized />);
    expect(cardButton("Project A")).toBeInTheDocument();
    expect(cardButton("Ada")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /People on it/ })).toHaveAttribute(
      "href",
      "/people",
    );
    // The root's frame, and Ada's task.
    await waitFor(() =>
      expect(container.querySelectorAll(".react-flow__edge")).toHaveLength(2),
    );
  });

  it("says nothing of React Flow's own to a screen reader", async () => {
    const { container } = render(<Sized />);
    await waitFor(() =>
      expect(container.querySelectorAll(".react-flow__edge")).toHaveLength(2),
    );
    for (const node of container.querySelectorAll(".react-flow__node")) {
      expect(node).not.toHaveAttribute("aria-roledescription");
      expect(node).not.toHaveAttribute("aria-describedby");
    }
    for (const edge of container.querySelectorAll(".react-flow__edge")) {
      expect(edge).toHaveAttribute("aria-hidden", "true");
    }
    // Its English help for moving nodes with the keyboard is left empty.
    expect(container).not.toHaveTextContent(/arrow keys|press enter/i);
  });

  it("uses the app's pictures, and draws none for a name it doesn't know", () => {
    render(<Sized />);
    // Two cards and the group's chip.
    expect(screen.getAllByTestId("person-icon")).toHaveLength(3);
  });

  it("opens a card's details, dims what is not related, and closes with Escape", async () => {
    const user = userEvent.setup();
    render(<Sized />);
    await press(user, cardButton("Ada"));

    const details = screen.getByRole("complementary", { name: "Details" });
    expect(
      within(details).getByRole("heading", { name: "Ada" }),
    ).toBeInTheDocument();
    expect(within(details).getByText("Writer")).toBeInTheDocument();
    expect(
      within(details).getByRole("link", { name: "Open record" }),
    ).toHaveAttribute("href", "/people/ada");
    expect(isDimmed("Bob")).toBe(true);
    expect(isDimmed("First draft")).toBe(false);

    // From inside the panel, so the focus has to come back to the card.
    within(details).getByRole("button", { name: "Close" }).focus();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
    expect(cardButton("Ada")).toHaveFocus();
    expect(isDimmed("Bob")).toBe(false);
  });

  it("shows only the next card's facts after facts that share a label", async () => {
    const user = userEvent.setup();
    const twins: RelationCanvasGraph = {
      ...graph,
      frames: graph.frames.map((frame) => ({
        ...frame,
        cards: frame.cards.map((card) =>
          card.id === "ada"
            ? {
                ...card,
                facts: [
                  { label: "Note", value: "First" },
                  { label: "Note", value: "Second" },
                  { label: "Note", value: "Third" },
                ],
              }
            : card,
        ),
      })),
    };
    render(<Sized graph={twins} />);
    await press(user, cardButton("Ada"));
    await press(user, cardButton("Bob"));

    const details = screen.getByRole("complementary", { name: "Details" });
    expect(within(details).getAllByRole("definition")).toHaveLength(1);
    expect(within(details).queryByText("Second")).not.toBeInTheDocument();
  });

  it("walks from a card to the one it is connected to, keeping the focus", async () => {
    const user = userEvent.setup();
    render(<Sized defaultView={{ selected: "ada" }} />);
    const details = screen.getByRole("complementary", { name: "Details" });
    await press(
      user,
      within(details).getByRole("button", { name: /First draft/ }),
    );
    const heading = within(screen.getByRole("complementary")).getByRole(
      "heading",
      { name: "First draft" },
    );
    // The pressed button went with Ada's details: the focus is on the new title.
    expect(heading).toHaveFocus();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
    expect(cardButton("First draft")).toHaveFocus();
  });

  it("moves to a frame from the root's details without selecting it", async () => {
    const user = userEvent.setup();
    const onViewChange = jest.fn();
    render(
      <Sized defaultView={{ selected: "project" }} onViewChange={onViewChange} />,
    );
    const details = screen.getByRole("complementary", { name: "Details" });
    await press(
      user,
      within(details).getByRole("button", { name: /People on it/ }),
    );
    expect(onViewChange).not.toHaveBeenCalled();
    expect(
      within(screen.getByRole("complementary")).getByRole("heading", {
        name: "Project A",
      }),
    ).toBeInTheDocument();
  });

  it("switches a group off and shows only what needs attention", async () => {
    const user = userEvent.setup();
    render(<Sized />);
    await user.click(screen.getByRole("button", { name: "Needs attention" }));
    expect(findCard("Bob")).toBeUndefined();
    expect(cardButton("Ada")).toBeInTheDocument();

    const tasks = screen.getByRole("button", {
      name: "Tasks 1 needs attention",
    });
    expect(tasks).toHaveAttribute("aria-pressed", "true");
    await user.click(tasks);
    expect(tasks).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("Nothing needs attention")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Everything" }));
    expect(cardButton("Bob")).toBeInTheDocument();
    expect(findCard("First draft")).toBeUndefined();
  });

  it("leaves the view to the app when it passes one", async () => {
    const user = userEvent.setup();
    const onViewChange = jest.fn();
    const view: RelationCanvasView = {
      selected: "bob",
      attention: false,
      hiddenGroups: ["unknown"],
    };
    render(<Sized onViewChange={onViewChange} view={view} />);
    await press(user, cardButton("Ada"));
    expect(onViewChange).toHaveBeenCalledWith({ ...view, selected: "ada" });
    // The app did not take the change over, so Bob stays selected.
    expect(
      within(screen.getByRole("complementary")).getByRole("heading", {
        name: "Bob",
      }),
    ).toBeInTheDocument();
  });

  it("ignores a selected id that is not on the canvas", () => {
    render(<Sized defaultView={{ selected: "gone" }} />);
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
    expect(isDimmed("Bob")).toBe(false);
  });

  it("holds long frames back, and opens the one that hides the selected card", async () => {
    const user = userEvent.setup();
    const people = Array.from({ length: 20 }, (_, index) =>
      person(`p${index}`, `Person ${index}.`),
    );
    const long: RelationCanvasGraph = {
      ...graph,
      links: [],
      frames: [{ ...graph.frames[0]!, cards: people }],
    };
    const { unmount } = render(<Sized graph={long} />);
    expect(findCard("Person 19.")).toBeUndefined();
    await press(user, screen.getByRole("button", { name: "Show 8 more" }));
    expect(cardButton("Person 19.")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Show fewer" }),
    ).toBeInTheDocument();
    unmount();

    render(<Sized defaultView={{ selected: "p19" }} graph={long} />);
    expect(cardButton("Person 19.")).toBeInTheDocument();
  });

  it("keeps a frame the person closed closed when the same data comes again", async () => {
    const user = userEvent.setup();
    const people = Array.from({ length: 20 }, (_, index) =>
      person(`p${index}`, `Person ${index}.`),
    );
    const long: RelationCanvasGraph = {
      ...graph,
      links: [],
      frames: [{ ...graph.frames[0]!, cards: people }],
    };
    const { rerender } = render(
      <Sized defaultView={{ selected: "p19" }} graph={long} />,
    );
    await press(user, screen.getByRole("button", { name: "Show fewer" }));
    expect(findCard("Person 19.")).toBeUndefined();

    rerender(
      <Sized defaultView={{ selected: "p19" }} graph={structuredClone(long)} />,
    );
    expect(findCard("Person 19.")).toBeUndefined();
  });

  it("leaves the focus alone when the app takes up a walk after the person moved on", async () => {
    const user = userEvent.setup();
    const view: RelationCanvasView = {
      selected: "ada",
      attention: false,
      hiddenGroups: [],
    };
    const { rerender } = render(<Sized onViewChange={() => {}} view={view} />);
    await press(
      user,
      within(screen.getByRole("complementary")).getByRole("button", {
        name: /First draft/,
      }),
    );
    const zoomIn = screen.getByRole("button", { name: "Zoom in" });
    zoomIn.focus();

    rerender(
      <Sized onViewChange={() => {}} view={{ ...view, selected: "draft" }} />,
    );
    expect(
      within(screen.getByRole("complementary")).getByRole("heading", {
        name: "First draft",
      }),
    ).toBeInTheDocument();
    expect(zoomIn).toHaveFocus();
  });

  it("opens the frame of a card the app selects later, from its address say", () => {
    const people = Array.from({ length: 20 }, (_, index) =>
      person(`p${index}`, `Person ${index}.`),
    );
    const long: RelationCanvasGraph = {
      ...graph,
      links: [],
      frames: [{ ...graph.frames[0]!, cards: people }],
    };
    const view: RelationCanvasView = {
      selected: null,
      attention: false,
      hiddenGroups: [],
    };
    const { rerender } = render(<Sized graph={long} view={view} />);
    expect(findCard("Person 19.")).toBeUndefined();

    rerender(<Sized graph={long} view={{ ...view, selected: "p19" }} />);
    expect(cardButton("Person 19.")).toBeInTheDocument();
    expect(
      within(screen.getByRole("complementary")).getByRole("heading", {
        name: "Person 19.",
      }),
    ).toBeInTheDocument();
  });

  it("says why a frame has no cards, on the canvas and in the root's details", async () => {
    const user = userEvent.setup();
    const [people, tasks] = graph.frames;
    render(
      <Sized
        graph={{
          ...graph,
          links: [],
          frames: [
            { ...people!, cards: [], error: "The list didn't load." },
            { ...tasks!, cards: [] },
          ],
        }}
      />,
    );
    expect(screen.getByText("The list didn't load.")).toHaveClass(
      "text-destructive",
    );
    expect(screen.getByText("None")).toBeInTheDocument();
    // In focus mode a screen reader hears it with the frame's title.
    expect(
      screen.getByRole("link", { name: /People on it/ }),
    ).toHaveAccessibleDescription("The list didn't load.");

    await press(user, cardButton("Project A"));
    const frame = within(screen.getByRole("complementary")).getByRole(
      "button",
      { name: /People on it/ },
    );
    expect(frame).toHaveTextContent("The list didn't load.");
    expect(frame.querySelector("[data-tone]")).toHaveAttribute(
      "data-tone",
      "destructive",
    );
  });

  it("takes every text from the app, and keeps the default of one left undefined", () => {
    render(
      <Sized
        labels={{
          canvas: "Tuval",
          fit: "Hepsini sığdır",
          zoomIn: undefined,
          needAttention: (count) => `${count} dikkat ister`,
          tones: { destructive: "Acil" },
        }}
        onRefresh={() => {}}
        toolbarEnd={<a href="/list">Liste</a>}
      />,
    );
    expect(screen.getByRole("region", { name: "Tuval" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Hepsini sığdır" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Zoom in" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Tasks 1 dikkat ister" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Acil")).toBeInTheDocument();
    expect(screen.getByText("Soon")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Liste" })).toBeInTheDocument();
  });

  it("has a refresh button only when the app can refresh", async () => {
    const user = userEvent.setup();
    const onRefresh = jest.fn();
    const { rerender } = render(<Sized />);
    const name = "Read the data again";
    expect(screen.queryByRole("button", { name })).toBeNull();
    rerender(<Sized onRefresh={onRefresh} />);
    await user.click(screen.getByRole("button", { name }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
    rerender(<Sized onRefresh={onRefresh} refreshing />);
    expect(screen.getByRole("button", { name })).toBeDisabled();
  });
});

describe("RelationCanvasLoading", () => {
  it("renders on the server in both shapes, with one announcement", () => {
    for (const layout of ["root", "frames"] as const) {
      const html = renderToString(
        <RelationCanvasLoading label="Yükleniyor" layout={layout} />,
      );
      expect(html).toContain('role="status"');
      expect(html.match(/Yükleniyor/g)).toHaveLength(1);
    }
  });
});
