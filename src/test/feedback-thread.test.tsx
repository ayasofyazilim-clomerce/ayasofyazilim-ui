import fs from "fs";
import path from "path";
import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import {
  FeedbackThread,
  type FeedbackThreadEntry,
  type FeedbackThreadMessage,
} from "../custom/feedback-thread";

/**
 * The thread shows one feedback item's conversation. It is given words and addresses and fetches nothing, so these
 * tests only look at what it draws from its props.
 */

/** An item that must exist: the tests index lists the render has just made. */
function at<T>(items: readonly T[], index: number): T {
  const item = items[index];
  if (item === undefined) throw new Error(`No item at ${index}`);
  return item;
}

const message: FeedbackThreadMessage = {
  who: "Sam",
  time: "16 Dec 2026, 14:12",
  dateTime: "2026-12-16T14:12:00Z",
  text: "The grid freezes when I sort.\nIt happens every time.",
  images: [
    { id: "i1", src: "/img/1", alt: "Screenshot of the grid" },
    { id: "i2", src: "/img/2", alt: "The error", href: "/img/2/full" },
  ],
};

const entries: FeedbackThreadEntry[] = [
  {
    kind: "event",
    id: "e1",
    who: "Alex",
    action: "changed the status from New to Under review",
    time: "16 Dec 2026, 15:00",
    dateTime: "2026-12-16T15:00:00Z",
    tone: "info",
  },
  {
    kind: "reply",
    id: "e2",
    who: "Alex",
    time: "16 Dec 2026, 15:02",
    text: "Thanks. Which browser?",
  },
];

describe("FeedbackThread", () => {
  it("shows the message with its sender, time and text, keeping the line breaks", () => {
    render(<FeedbackThread message={message} entries={[]} />);
    const article = screen.getByRole("article");
    expect(within(article).getByText("Sam")).toBeInTheDocument();
    const time = within(article).getByText("16 Dec 2026, 14:12");
    expect(time.tagName).toBe("TIME");
    expect(time).toHaveAttribute("datetime", "2026-12-16T14:12:00Z");
    const text = within(article).getByText(/The grid freezes/);
    expect(text.textContent).toBe(
      "The grid freezes when I sort.\nIt happens every time."
    );
    expect(text.className).toMatch(/whitespace-pre-wrap/);
  });

  it("lets each name and text choose its own direction", () => {
    render(<FeedbackThread message={message} entries={entries} />);
    const names = [screen.getByText("Sam"), ...screen.getAllByText("Alex")];
    expect(names).toHaveLength(3);
    for (const name of names) expect(name).toHaveAttribute("dir", "auto");
    for (const text of [/^The grid freezes/, "Thanks. Which browser?"]) {
      expect(screen.getByText(text).closest("[dir]")).toHaveAttribute(
        "dir",
        "auto"
      );
    }
  });

  it("shows the pictures as links that open larger in a new tab", () => {
    render(<FeedbackThread message={message} entries={[]} />);
    const list = screen.getByRole("list", { name: "Images" });
    const links = within(list).getAllByRole("link");
    expect(links).toHaveLength(2);
    const first = at(links, 0);
    const second = at(links, 1);
    expect(first).toHaveAttribute("href", "/img/1");
    expect(first).toHaveAttribute("target", "_blank");
    expect(first).toHaveAttribute("rel", "noopener noreferrer");
    expect(first).toHaveAccessibleName(
      "Screenshot of the grid. Opens larger in a new tab"
    );
    expect(second).toHaveAttribute("href", "/img/2/full");
    // The picture itself carries no second description: the link names it.
    expect(
      within(first).getByRole("presentation", { hidden: true })
    ).toHaveAttribute("src", "/img/1");
  });

  it("has no remove button unless it is given a handler, then calls it with the picture", () => {
    const { rerender } = render(
      <FeedbackThread message={message} entries={[]} />
    );
    expect(
      screen.queryByRole("button", { name: /Remove image/ })
    ).not.toBeInTheDocument();

    const onRemoveImage = jest.fn();
    rerender(
      <FeedbackThread
        message={message}
        entries={[]}
        onRemoveImage={onRemoveImage}
      />
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Remove image: The error" })
    );
    expect(onRemoveImage).toHaveBeenCalledTimes(1);
    expect(onRemoveImage).toHaveBeenCalledWith(message.images?.[1]);
  });

  it("lists replies and events in the order given, an event as a sentence and a reply as a block", () => {
    render(<FeedbackThread message={message} entries={entries} />);
    const list = screen.getByRole("list", { name: "Replies and changes" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    const event = at(items, 0);
    const reply = at(items, 1);
    expect(event).toHaveAttribute("data-kind", "event");
    expect(event).toHaveTextContent(
      "Alex changed the status from New to Under review"
    );
    expect(
      within(event).getByText("16 Dec 2026, 15:00")
    ).toHaveAttribute("datetime", "2026-12-16T15:00:00Z");
    expect(reply).toHaveAttribute("data-kind", "reply");
    expect(within(reply).getByText("Thanks. Which browser?")).toBeInTheDocument();
  });

  it("says there are no replies yet when there are none", () => {
    render(<FeedbackThread message={message} entries={[]} />);
    expect(screen.getByText("No replies yet.")).toBeInTheDocument();
    expect(
      screen.queryByRole("list", { name: "Replies and changes" })
    ).not.toBeInTheDocument();
  });

  it("puts what the app gives between the message and the replies, and leaves the slot out without it", () => {
    const { rerender } = render(
      <FeedbackThread message={message} entries={entries} />
    );
    expect(
      document.querySelector("[data-slot='feedback-thread-after-message']")
    ).toBeNull();

    rerender(
      <FeedbackThread
        afterMessage={<p>Notes on the page</p>}
        entries={entries}
        message={message}
      />
    );
    const slot = document.querySelector(
      "[data-slot='feedback-thread-after-message']"
    ) as HTMLElement;
    expect(within(slot).getByText("Notes on the page")).toBeInTheDocument();
    // After the message's words and its pictures, before the first reply or event.
    const article = screen.getByRole("article");
    expect(
      article.compareDocumentPosition(slot) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(article.contains(slot)).toBe(false);
    const reply = screen.getByText("Thanks. Which browser?");
    expect(
      slot.compareDocumentPosition(reply) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it("shows the slot when there are no replies, before the empty line", () => {
    render(
      <FeedbackThread
        afterMessage={<p>Notes on the page</p>}
        entries={[]}
        message={message}
      />
    );
    const notes = screen.getByText("Notes on the page");
    expect(
      notes.compareDocumentPosition(screen.getByText("No replies yet.")) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it("puts the composer under the thread, and leaves the slot out without one", () => {
    const { rerender } = render(
      <FeedbackThread message={message} entries={entries} />
    );
    expect(
      document.querySelector("[data-slot='feedback-thread-composer']")
    ).toBeNull();

    rerender(
      <FeedbackThread
        message={message}
        entries={entries}
        composer={<textarea aria-label="Reply" />}
      />
    );
    const slot = document.querySelector(
      "[data-slot='feedback-thread-composer']"
    );
    expect(slot).not.toBeNull();
    expect(
      within(slot as HTMLElement).getByLabelText("Reply")
    ).toBeInTheDocument();
    // After the last entry in the document order.
    const reply = screen.getByText("Thanks. Which browser?");
    expect(
      reply.compareDocumentPosition(slot as HTMLElement) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it("uses the texts it is given, and the English ones for the rest", () => {
    render(
      <FeedbackThread
        message={message}
        entries={entries}
        texts={{
          conversation: "Yanıtlar ve değişiklikler",
          images: "Görseller",
          openImage: "Yeni sekmede açılır",
        }}
        onRemoveImage={() => undefined}
      />
    );
    expect(
      screen.getByRole("list", { name: "Yanıtlar ve değişiklikler" })
    ).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Görseller" })).toBeInTheDocument();
    expect(
      screen.getAllByRole("link")[0]
    ).toHaveAccessibleName("Screenshot of the grid. Yeni sekmede açılır");
    // Not passed: the English default stays.
    expect(
      screen.getByRole("button", { name: "Remove image: The error" })
    ).toBeInTheDocument();
  });

  it("takes everything as props: no fetch, no storage, theme tokens only", () => {
    const source = fs.readFileSync(
      path.join(__dirname, "../custom/feedback-thread.tsx"),
      "utf8"
    );
    expect(source).not.toMatch(/\bfetch\(/);
    expect(source).not.toMatch(/\b(?:localStorage|sessionStorage|XMLHttpRequest)\b/);
    expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(source).not.toMatch(/\brgba?\(/);
    expect(source).not.toMatch(
      /\b(?:bg|text|border|ring|fill|stroke)-(?:white|black|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone)\b/
    );
  });
});
