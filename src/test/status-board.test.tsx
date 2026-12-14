import React from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import {
  StatusBoard,
  StatusBoardCard,
  StatusBoardCards,
  StatusBoardColumn,
  StatusBoardColumnLoading,
  StatusBoardEmpty,
  StatusBoardMore,
} from "../custom/status-board";

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ children, ...props }: React.ComponentProps<"a">) => (
    <a {...props}>{children}</a>
  ),
}));

const cls = (el: Element | null) => el?.getAttribute("class") ?? "";

function TasksBoard() {
  return (
    <StatusBoard aria-label="Tasks by status">
      <StatusBoardColumn title="To do" count={12} tone="info">
        <StatusBoardCards>
          <StatusBoardCard href="/tasks/1">Write the report</StatusBoardCard>
          <StatusBoardCard href="/tasks/2">Book the room</StatusBoardCard>
        </StatusBoardCards>
        <StatusBoardMore href="?todo=40" />
      </StatusBoardColumn>
      <StatusBoardColumn title="Done" count={0} tone="success">
        <StatusBoardEmpty />
      </StatusBoardColumn>
    </StatusBoard>
  );
}

describe("StatusBoard", () => {
  it("names the board and each column by its title", () => {
    render(<TasksBoard />);
    expect(
      screen.getByRole("group", { name: "Tasks by status" }),
    ).toBeInTheDocument();
    const todo = screen.getByRole("region", { name: "To do" });
    expect(
      within(todo).getByRole("heading", { level: 3, name: /To do/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Done" })).toBeInTheDocument();
  });

  it("shows the count, with a text for screen readers", () => {
    render(<TasksBoard />);
    const todo = screen.getByRole("region", { name: "To do" });
    expect(within(todo).getByText("12")).toHaveAttribute("aria-hidden", "true");
    expect(within(todo).getByText("12 items")).toHaveClass("sr-only");
    expect(
      within(screen.getByRole("region", { name: "Done" })).getByText("0 items"),
    ).toBeInTheDocument();
  });

  it("takes the count's text and the heading level as props", () => {
    render(
      <StatusBoardColumn
        title="Açık"
        count={1}
        headingLevel={2}
        countLabel="1 kayıt"
      />,
    );
    expect(
      screen.getByRole("heading", { level: 2, name: /Açık/ }),
    ).toBeInTheDocument();
    expect(screen.getByText("1 kayıt")).toBeInTheDocument();
  });

  it("takes the count's text as a string, so a server page can pass it", () => {
    // A function prop can't cross from a server component to this client
    // component, so the text comes in whole.
    const html = renderToString(
      <StatusBoardColumn title="To do" count={2} countLabel="2 open tasks" />,
    );
    expect(html).toContain("2 open tasks");
  });

  it("leaves the count out when there is none", () => {
    const { container } = render(<StatusBoardColumn title="To do" />);
    expect(
      container.querySelector('[data-slot="status-board-column-count"]'),
    ).toBeNull();
  });

  it("lists the cards, each a link to its record", () => {
    render(<TasksBoard />);
    const todo = screen.getByRole("region", { name: "To do" });
    const items = within(within(todo).getByRole("list")).getAllByRole(
      "listitem",
    );
    expect(items).toHaveLength(2);
    expect(
      within(items[0]!).getByRole("link", { name: "Write the report" }),
    ).toHaveAttribute("href", "/tasks/1");
  });

  it("renders a card without href as plain text", () => {
    render(
      <StatusBoardCards>
        <StatusBoardCard>Waiting for a reply</StatusBoardCard>
      </StatusBoardCards>,
    );
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText("Waiting for a reply")).toHaveAttribute(
      "data-slot",
      "status-board-card",
    );
  });

  it("renders your own element as the card with asChild", async () => {
    const open = jest.fn();
    render(
      <StatusBoardCards>
        <StatusBoardCard asChild>
          <button type="button" onClick={open}>
            Book the room
          </button>
        </StatusBoardCard>
      </StatusBoardCards>,
    );
    const card = screen.getByRole("button", { name: "Book the room" });
    expect(card).toHaveAttribute("data-slot", "status-board-card");
    expect(cls(card)).toContain("rounded-lg");
    await userEvent.click(card);
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("shows the empty state with its default or own text", () => {
    const { rerender } = render(<StatusBoardEmpty />);
    expect(screen.getByText("Nothing here")).toBeInTheDocument();
    rerender(<StatusBoardEmpty>Kayıt yok</StatusBoardEmpty>);
    expect(screen.getByText("Kayıt yok")).toBeInTheDocument();
  });

  it("colours the dot with a theme token, hidden from screen readers", () => {
    const { container } = render(<TasksBoard />);
    const dots = container.querySelectorAll(
      '[data-slot="status-board-column-tone"]',
    );
    expect(dots).toHaveLength(2);
    expect(dots[0]).toHaveAttribute("data-tone", "info");
    expect(dots[0]).toHaveAttribute("aria-hidden", "true");
    expect(cls(dots[0]!)).toContain("bg-info");
    expect(cls(dots[1]!)).toContain("bg-success");
    for (const dot of dots) {
      expect(cls(dot)).not.toMatch(/bg-(blue|green|red|yellow|gray)-\d/);
    }
  });
});

describe("StatusBoardMore", () => {
  it("is a link with href", () => {
    render(<StatusBoardMore href="?todo=40" />);
    expect(screen.getByRole("link", { name: "Show more" })).toHaveAttribute(
      "href",
      "?todo=40",
    );
  });

  it("is a button with onClick, with its own text", async () => {
    const more = jest.fn();
    render(<StatusBoardMore onClick={more}>Daha fazla</StatusBoardMore>);
    await userEvent.click(screen.getByRole("button", { name: "Daha fazla" }));
    expect(more).toHaveBeenCalledTimes(1);
  });

  it("is disabled with a spinner while loading, even with href", () => {
    render(
      <StatusBoardMore href="?todo=40" loading loadingLabel="Yükleniyor" />,
    );
    expect(screen.queryByRole("link")).toBeNull();
    const button = screen.getByRole("button", { name: /Show more/ });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(
      screen.getByRole("status", { name: "Yükleniyor" }),
    ).toBeInTheDocument();
  });
});

describe("StatusBoardColumnLoading", () => {
  it("shows the title, placeholder cards and a busy state", () => {
    const { container } = render(
      <StatusBoardColumnLoading title="To do" tone="info" cards={4} />,
    );
    const column = screen.getByRole("region", { name: "To do" });
    expect(column).toHaveAttribute("aria-busy", "true");
    expect(within(column).getByRole("status")).toHaveTextContent("Loading");
    expect(
      container.querySelectorAll('[data-slot="status-board-card-skeleton"]'),
    ).toHaveLength(4);
    expect(within(column).queryByRole("list")).toBeNull();
  });

  it("takes the busy text as a prop", () => {
    render(<StatusBoardColumnLoading title="Açık" loadingLabel="Yükleniyor" />);
    expect(screen.getByRole("status")).toHaveTextContent("Yükleniyor");
  });
});
