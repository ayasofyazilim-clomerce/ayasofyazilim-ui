import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { FeedbackNotesView } from "../custom/feedback-notes-view";
import { parsePageNotesText } from "../lib/page-notes-text";

/**
 * The view draws the notes of an item from its text. It fetches nothing, so these tests give it text and look at what it
 * draws: the cards, the map, and how the two follow each other.
 */

/** An item that must exist: the tests index lists they have just checked. */
function at<T>(items: readonly T[], index: number): T {
  const item = items[index];
  if (item === undefined) throw new Error(`No item at ${index}`);
  return item;
}

const TEXT = [
  "The dates look wrong.",
  "",
  "Notes (3) · Orders · /en/orders · 1440x900",
  "",
  '1. "Date looks wrong" [element 612,340 118x19]',
  '   - cell "29 Dec 2026", column "Due date", in the table "Orders"',
  '   - [data-testid="order-due-date"]',
  '2. "Typo in the name?" [text 120,500 210x18]',
  '   - the text "Delivery address"',
  '3. "Too much space here" [area 434,108 490x82]',
  '   - area 490x82 at 434,108, covering the cards "Open", "Late" and "Done"',
].join("\n");

const cardOf = (container: HTMLElement, n: number) =>
  container.querySelector<HTMLElement>(
    `[data-slot="feedback-notes-view-card"][data-note="${n}"]`,
  ) as HTMLElement;
const boxOf = (container: HTMLElement, n: number) =>
  container.querySelector<HTMLElement>(
    `[data-slot="feedback-notes-view-box"][data-note="${n}"]`,
  ) as HTMLElement;

describe("FeedbackNotesView: the cards", () => {
  it("draws a card for each note with its number, the sender's words, its kind and what it points at", () => {
    const { container } = render(<FeedbackNotesView text={TEXT} />);
    const list = screen.getByRole("list", { name: "Notes on the page" });
    // The lines under "How to find it" are a list inside a card, so ask for the cards by what they are.
    const cards = Array.from(
      list.querySelectorAll<HTMLElement>(
        '[data-slot="feedback-notes-view-card"]',
      ),
    );
    expect(cards).toHaveLength(3);

    const first = at(cards, 0);
    expect(within(first).getByText("Date looks wrong")).toBeInTheDocument();
    expect(within(first).getByText("Element")).toBeInTheDocument();
    expect(
      within(first).getByText(
        'cell "29 Dec 2026", column "Due date", in the table "Orders"',
      ),
    ).toBeInTheDocument();
    expect(within(at(cards, 1)).getByText("Text")).toBeInTheDocument();
    expect(within(at(cards, 2)).getByText("Area")).toBeInTheDocument();
    expect(cardOf(container, 2)).toBe(at(cards, 1));
  });

  it("folds the lines about where a note is under 'How to find it', and has none for a note with one line", () => {
    const { container } = render(<FeedbackNotesView text={TEXT} />);
    const first = cardOf(container, 1);
    const details = first.querySelector("details");
    expect(details).not.toBeNull();
    expect(details).not.toHaveAttribute("open");
    expect(within(first).getByText("How to find it (1)")).toBeInTheDocument();
    expect(
      within(first).getByText('[data-testid="order-due-date"]'),
    ).toBeInTheDocument();
    expect(cardOf(container, 2).querySelector("details")).toBeNull();
    expect(cardOf(container, 3).querySelector("details")).toBeNull();
  });

  it("names a note for a screen reader before its words", () => {
    render(<FeedbackNotesView text={TEXT} />);
    expect(
      screen.getByRole("button", { name: /^Note 2\s+Typo in the name\?/ }),
    ).toBeInTheDocument();
  });

  it("reads the notes it was given instead of the text, when both are", () => {
    const notes = parsePageNotesText(TEXT);
    const other = 'Notes (1) · T · /p · 1x1\n\n1. "Other" [area 0,0 1x1]';
    render(<FeedbackNotesView notes={notes} text={other} />);
    expect(screen.getByText("Date looks wrong")).toBeInTheDocument();
    expect(screen.queryByText("Other")).toBeNull();
  });

  it("draws nothing for a text with no notes, and for no text", () => {
    const { container, rerender } = render(
      <FeedbackNotesView text="Just words." />,
    );
    expect(container).toBeEmptyDOMElement();
    rerender(<FeedbackNotesView />);
    expect(container).toBeEmptyDOMElement();
    rerender(<FeedbackNotesView notes={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("takes every label from its props, kinds included, and keeps the English for the rest", () => {
    const { container } = render(
      <FeedbackNotesView
        labels={{
          notes: "Notlar",
          note: "Not {0}",
          howToFind: "Nasıl bulunur ({0})",
          kinds: { element: "Öğe" },
          mapCaption: "Pencere {0} × {1}",
          page: "Sayfa: {0}",
        }}
        text={TEXT}
      />,
    );
    const list = screen.getByRole("list", { name: "Notlar" });
    expect(list).toBeInTheDocument();
    // The legend says the kinds too, so the cards are asked on their own.
    expect(within(list).getByText("Öğe")).toBeInTheDocument();
    expect(within(list).getByText("Text")).toBeInTheDocument();
    expect(screen.getByText("Nasıl bulunur (1)")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /^Not 1\s/ }),
    ).toBeInTheDocument();
    expect(screen.getByText("Pencere 1440 × 900")).toBeInTheDocument();
    expect(screen.getByText("Sayfa: /en/orders")).toBeInTheDocument();
    expect(
      container.querySelector('[data-slot="feedback-notes-view-map"]'),
    ).not.toBeNull();
  });
});

describe("FeedbackNotesView: the map", () => {
  it("sketches the sender's window to scale with a numbered box for each note, solid or dashed by kind", () => {
    const { container } = render(<FeedbackNotesView text={TEXT} />);
    const frame = container.querySelector<HTMLElement>(
      '[data-slot="feedback-notes-view-frame"]',
    );
    expect(frame).not.toBeNull();
    expect(frame?.style.aspectRatio).toBe("1440 / 900");
    // At most 240px tall, so 1440x900 is at most 384px wide, and never wider than its column.
    expect(frame?.style.width).toBe("min(100%, 384px)");
    expect(frame).toHaveAttribute("aria-hidden", "true");
    expect(
      screen.getByText("Where each note was in the window, 1440 × 900"),
    ).toBeInTheDocument();
    expect(screen.getByText("Page: /en/orders")).toBeInTheDocument();

    const first = boxOf(container, 1);
    expect(first.style.left).toBe(`${(612 / 1440) * 100}%`);
    expect(first.style.top).toBe(`${(340 / 900) * 100}%`);
    expect(first.style.width).toBe(`${(118 / 1440) * 100}%`);
    expect(first.style.height).toBe(`${(19 / 900) * 100}%`);
    expect(within(first).getByText("1")).toBeInTheDocument();
    expect(first.className).toContain("border-solid");
    expect(boxOf(container, 2).className).toContain("border-solid");
    expect(boxOf(container, 3).className).toContain("border-dashed");
    expect(first.style.zIndex).toBe("1");
  });

  it("names the page of the first note beside the map, and leaves the line out when the header has no address", () => {
    const { container, rerender } = render(<FeedbackNotesView text={TEXT} />);
    const page = container.querySelector(
      '[data-slot="feedback-notes-view-page"]',
    );
    expect(page).toHaveTextContent("Page: /en/orders");

    rerender(
      <FeedbackNotesView
        text={'Notes (1) · T ·  · 800x600\n\n1. "x" [area 1,2 30x40]'}
      />,
    );
    expect(
      container.querySelector('[data-slot="feedback-notes-view-page"]'),
    ).toBeNull();
    expect(
      container.querySelector('[data-slot="feedback-notes-view-frame"]'),
    ).not.toBeNull();
  });

  it("says the page even when no note can be placed, and draws no frame for a window no note fits in", () => {
    const { container } = render(
      <FeedbackNotesView
        text={
          'Notes (1) · T · /en/orders · 1x100000\n\n1. "x" [area 1,2 30x40]'
        }
      />,
    );
    // A window that is not one (here 1 by 100,000 pixels) is not drawn: the cards are all there is.
    expect(
      container.querySelector('[data-slot="feedback-notes-view-frame"]'),
    ).toBeNull();
    expect(screen.getByText("Page: /en/orders")).toBeInTheDocument();
    expect(screen.getByText("Not on the map: 1")).toBeInTheDocument();
  });

  it("clips a box that is partly outside the window, and leaves out one that is wholly outside", () => {
    const { container } = render(
      <FeedbackNotesView
        text={[
          "Notes (3) · T · /p · 100x100",
          "",
          '1. "a" [area -20,-10 60x50]',
          '2. "b" [area 200,200 10x10]',
          '3. "c" [element 90,90 40x40]',
        ].join("\n")}
      />,
    );
    const partly = boxOf(container, 1);
    expect(partly.style.left).toBe("0%");
    expect(partly.style.top).toBe("0%");
    expect(partly.style.width).toBe("40%");
    expect(partly.style.height).toBe("40%");
    expect(boxOf(container, 2)).toBeNull();
    expect(boxOf(container, 3).style.width).toBe("10%");
    expect(screen.getByText("Not on the map: 2")).toBeInTheDocument();
  });

  it("says so for a note without a place, and for a note made on another page, and draws neither", () => {
    const { container } = render(
      <FeedbackNotesView
        text={[
          "Notes (3) · Orders · /en/orders · 800x600",
          "",
          '1. "On the map" [area 10,10 100x100]',
          '2. "No place" [text]',
          '3. "Elsewhere" · /en/customers [area 10,10 100x100]',
        ].join("\n")}
      />,
    );
    expect(boxOf(container, 1)).not.toBeNull();
    expect(boxOf(container, 2)).toBeNull();
    expect(boxOf(container, 3)).toBeNull();
    expect(screen.getByText("Not on the map: 2")).toBeInTheDocument();
    expect(
      screen.getByText("Made on other pages, so not on the map: 3"),
    ).toBeInTheDocument();
    expect(
      within(cardOf(container, 3)).getByText(
        "Made on another page: /en/customers",
      ),
    ).toBeInTheDocument();
    expect(within(cardOf(container, 2)).getByText("Text")).toBeInTheDocument();
  });

  it("draws no frame when no note can be placed, but still says why", () => {
    const { container } = render(
      <FeedbackNotesView
        text={'Notes (1) · T · /p · 800x600\n\n1. "x" [element]'}
      />,
    );
    expect(
      container.querySelector('[data-slot="feedback-notes-view-frame"]'),
    ).toBeNull();
    expect(screen.getByText("Not on the map: 1")).toBeInTheDocument();
  });

  it("gives an item sent before the token cards without a kind, no map, and one line that says so", () => {
    const { container } = render(
      <FeedbackNotesView
        text={[
          "Notes (2) · Orders · /en/orders · 1440x900",
          "",
          '1. "Date looks wrong"',
          '   - cell "29 Dec 2026"',
          '2. "Typo"',
          '   - the text "Delivery address"',
        ].join("\n")}
      />,
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(
      container.querySelector('[data-slot="feedback-notes-view-frame"]'),
    ).toBeNull();
    expect(
      container.querySelector('[data-slot="feedback-notes-view-box"]'),
    ).toBeNull();
    expect(
      screen.getByText(
        "No page map: this item was sent before notes kept their place in the window.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("Element")).toBeNull();
    expect(screen.queryByText("Text")).toBeNull();
    expect(screen.queryByText("Area")).toBeNull();
  });

  it("draws a box on top of a larger one that it is inside, so it can still be pointed at", () => {
    const { container } = render(
      <FeedbackNotesView
        text={[
          "Notes (2) · T · /p · 100x100",
          "",
          '1. "small" [element 10,10 5x5]',
          '2. "large" [area 0,0 100x100]',
        ].join("\n")}
      />,
    );
    const boxes = Array.from(
      container.querySelectorAll('[data-slot="feedback-notes-view-box"]'),
    ).map((box) => box.getAttribute("data-note"));
    expect(boxes).toEqual(["2", "1"]);
  });
});

describe("FeedbackNotesView: a card and its box follow each other", () => {
  it("lights up the box when the card is pointed at, and the card when the box is", () => {
    const { container } = render(<FeedbackNotesView text={TEXT} />);
    expect(cardOf(container, 2)).not.toHaveAttribute("data-active");
    expect(boxOf(container, 2)).not.toHaveAttribute("data-active");

    fireEvent.mouseEnter(cardOf(container, 2));
    expect(boxOf(container, 2)).toHaveAttribute("data-active", "true");
    expect(cardOf(container, 2)).toHaveAttribute("data-active", "true");
    expect(boxOf(container, 1)).not.toHaveAttribute("data-active");
    fireEvent.mouseLeave(cardOf(container, 2));
    expect(boxOf(container, 2)).not.toHaveAttribute("data-active");

    fireEvent.mouseEnter(boxOf(container, 3));
    expect(cardOf(container, 3)).toHaveAttribute("data-active", "true");
    expect(cardOf(container, 1)).not.toHaveAttribute("data-active");
    fireEvent.mouseLeave(boxOf(container, 3));
    expect(cardOf(container, 3)).not.toHaveAttribute("data-active");
  });

  it("lights the box when focus moves to a card, and puts it out when focus leaves", () => {
    const { container } = render(<FeedbackNotesView text={TEXT} />);
    const button = within(cardOf(container, 1)).getByRole("button", {
      name: /Date looks wrong/,
    });
    fireEvent.focus(button);
    expect(boxOf(container, 1)).toHaveAttribute("data-active", "true");
    fireEvent.blur(button);
    expect(boxOf(container, 1)).not.toHaveAttribute("data-active");
  });

  it("lifts the lit box above the others, so it can be seen where boxes overlap", () => {
    const { container } = render(<FeedbackNotesView text={TEXT} />);
    fireEvent.mouseEnter(cardOf(container, 2));
    expect(boxOf(container, 2).style.zIndex).toBe("2");
    expect(boxOf(container, 1).style.zIndex).toBe("1");
  });

  it("keeps the boxes out of the tab order and leaves their focus alone: the sketch is for pointers", () => {
    const { container } = render(<FeedbackNotesView text={TEXT} />);
    for (const n of [1, 2, 3]) {
      expect(boxOf(container, n)).toHaveAttribute("tabindex", "-1");
    }
    fireEvent.focus(boxOf(container, 2));
    expect(cardOf(container, 2)).not.toHaveAttribute("data-active");
  });

  it("keeps a card lit while focus moves between the controls inside it", () => {
    const onShow = jest.fn();
    const { container } = render(
      <FeedbackNotesView onShow={onShow} text={TEXT} />,
    );
    const card = cardOf(container, 1);
    const select = within(card).getByRole("button", {
      name: /Date looks wrong/,
    });
    const show = within(card).getByRole("button", { name: /^Show on page ›/ });
    fireEvent.focus(select);
    fireEvent.blur(select, { relatedTarget: show });
    expect(card).toHaveAttribute("data-active", "true");
    fireEvent.blur(show, { relatedTarget: document.body });
    expect(card).not.toHaveAttribute("data-active");
  });

  it("selects a note when its card or its box is pressed, and unselects it when it is pressed again", () => {
    const onSelect = jest.fn();
    const { container } = render(
      <FeedbackNotesView onSelect={onSelect} text={TEXT} />,
    );
    const select = (n: number) =>
      within(cardOf(container, n)).getByRole("button", {
        name: new RegExp(`^Note ${n}\\s`),
      });

    fireEvent.click(select(2));
    expect(onSelect).toHaveBeenLastCalledWith(2);
    expect(select(2)).toHaveAttribute("aria-pressed", "true");
    expect(select(1)).toHaveAttribute("aria-pressed", "false");
    expect(boxOf(container, 2)).toHaveAttribute("data-active", "true");
    expect(cardOf(container, 2)).toHaveAttribute("data-active", "true");

    fireEvent.click(boxOf(container, 3));
    expect(onSelect).toHaveBeenLastCalledWith(3);
    expect(select(3)).toHaveAttribute("aria-pressed", "true");
    expect(select(2)).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(select(3));
    expect(onSelect).toHaveBeenLastCalledWith(null);
    expect(select(3)).toHaveAttribute("aria-pressed", "false");
  });

  it("does not let focus into the sketch when a box is pressed, which a screen reader cannot reach", () => {
    const { container } = render(<FeedbackNotesView text={TEXT} />);
    const box = boxOf(container, 2);
    // A click on a button focuses it unless its mouse down is cancelled; the view cancels it (fireEvent says so by
    // returning false). jsdom does not move focus on a click, so this is the only part of it a test can see.
    expect(fireEvent.mouseDown(box)).toBe(false);
    fireEvent.click(box);
    expect(cardOf(container, 2)).toHaveAttribute("data-active", "true");
  });

  it("forgets its own selection when the text is another item's, and keeps it for the same text", () => {
    const { container, rerender } = render(<FeedbackNotesView text={TEXT} />);
    fireEvent.click(boxOf(container, 2));
    expect(boxOf(container, 2)).toHaveAttribute("data-active", "true");

    rerender(<FeedbackNotesView text={`${TEXT}`} />);
    expect(boxOf(container, 2)).toHaveAttribute("data-active", "true");

    rerender(
      <FeedbackNotesView
        text={TEXT.replace("Typo in the name?", "Another item's note")}
      />,
    );
    expect(container.querySelector('[data-active="true"]')).toBeNull();
    expect(screen.getByText("Another item's note")).toBeInTheDocument();
  });

  it("follows `selected` when the app controls it, and only asks for a change", () => {
    const onSelect = jest.fn();
    const { container, rerender } = render(
      <FeedbackNotesView onSelect={onSelect} selected={1} text={TEXT} />,
    );
    expect(boxOf(container, 1)).toHaveAttribute("data-active", "true");
    fireEvent.click(boxOf(container, 2));
    expect(onSelect).toHaveBeenLastCalledWith(2);
    // The app did not change `selected`, so nothing moved.
    expect(boxOf(container, 1)).toHaveAttribute("data-active", "true");
    expect(boxOf(container, 2)).not.toHaveAttribute("data-active");

    rerender(
      <FeedbackNotesView onSelect={onSelect} selected={2} text={TEXT} />,
    );
    expect(boxOf(container, 2)).toHaveAttribute("data-active", "true");
    expect(boxOf(container, 1)).not.toHaveAttribute("data-active");
    rerender(
      <FeedbackNotesView onSelect={onSelect} selected={null} text={TEXT} />,
    );
    expect(boxOf(container, 2)).not.toHaveAttribute("data-active");
  });

  it("ignores a selected number that no note has", () => {
    const { container } = render(
      <FeedbackNotesView selected={9} text={TEXT} />,
    );
    expect(container.querySelector('[data-active="true"]')).toBeNull();
  });
});

describe("FeedbackNotesView: Show on page", () => {
  it("has no link when the app gives no onShow", () => {
    render(<FeedbackNotesView text={TEXT} />);
    expect(screen.queryByRole("button", { name: /Show on page/ })).toBeNull();
  });

  it("has a link on the cards of notes made on the first note's page, and calls onShow with the note", () => {
    const onShow = jest.fn();
    render(
      <FeedbackNotesView
        onShow={onShow}
        text={[
          "Notes (3) · Orders · /en/orders · 800x600",
          "",
          '1. "Here" [area 10,10 100x100]',
          '2. "There" · /en/customers [area 10,10 100x100]',
          '3. "Also here" [element 5,5 10x10]',
        ].join("\n")}
      />,
    );
    const links = screen.getAllByRole("button", { name: /^Show on page ›/ });
    expect(links).toHaveLength(2);
    fireEvent.click(at(links, 1));
    expect(onShow).toHaveBeenCalledTimes(1);
    expect(onShow).toHaveBeenCalledWith(
      expect.objectContaining({ n: 3, words: "Also here", kind: "element" }),
    );
  });

  it("does not select the note when its link is pressed", () => {
    const onSelect = jest.fn();
    render(
      <FeedbackNotesView onSelect={onSelect} onShow={jest.fn()} text={TEXT} />,
    );
    fireEvent.click(
      at(screen.getAllByRole("button", { name: /^Show on page ›/ }), 0),
    );
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("gives each link a name of its own, so a list of links says which note each one is for", () => {
    render(<FeedbackNotesView onShow={jest.fn()} text={TEXT} />);
    const names = screen
      .getAllByRole("button", { name: /^Show on page ›/ })
      .map((link) => link.textContent);
    expect(names).toEqual([
      "Show on page › Note 1",
      "Show on page › Note 2",
      "Show on page › Note 3",
    ]);
  });

  it("leaves it to the app which cards get the link, when it gives canShow", () => {
    const onShow = jest.fn();
    const text = [
      "Notes (3) · Orders · /en/orders · 800x600",
      "",
      '1. "On the first page" [area 10,10 100x100]',
      '2. "On the second page" · /en/customers [area 10,10 100x100]',
      '3. "Also the second" · /en/customers [element 5,5 10x10]',
    ].join("\n");
    const notes = parsePageNotesText(text);
    // The item was sent from the second page: the notes made there can be shown, the first one cannot.
    render(
      <FeedbackNotesView
        canShow={(note) => (note.path ?? notes?.path) === "/en/customers"}
        notes={notes}
        onShow={onShow}
      />,
    );
    const links = screen.getAllByRole("button", { name: /^Show on page ›/ });
    expect(links).toHaveLength(2);
    fireEvent.click(at(links, 0));
    expect(onShow).toHaveBeenCalledWith(expect.objectContaining({ n: 2 }));
  });

  it("shows no link when canShow is given and onShow is not", () => {
    render(<FeedbackNotesView canShow={() => true} text={TEXT} />);
    expect(screen.queryByRole("button", { name: /Show on page/ })).toBeNull();
  });

  it("takes the link's words from the labels", () => {
    render(
      <FeedbackNotesView
        labels={{ showOnPage: "Sayfada göster" }}
        onShow={jest.fn()}
        text={TEXT}
      />,
    );
    expect(
      screen.getAllByRole("button", { name: /^Sayfada göster/ }),
    ).toHaveLength(3);
  });
});

describe("FeedbackNotesView: text that somebody wrote to break it", () => {
  const HOSTILE = [
    "Notes (3) · <img src=x onerror=alert(1)> · javascript:alert(1) · 800x600",
    "",
    '1. "<img src=x onerror=alert(1)>" [element 1,2 30x40]',
    "   - <script>window.__pwned = true</script>",
    '   - <a href="javascript:alert(2)">click</a>',
    '2. "<b>bold</b>" · javascript:alert(3) [area 10,10 20x20]',
    '3. "[area 1,1 1x1] — x" [text 50,50 10x10] — <iframe src="javascript:alert(4)"></iframe>',
  ].join("\n");

  it("draws every string as text: no element, link, script or handler comes out of it", () => {
    const { container } = render(
      <FeedbackNotesView onShow={jest.fn()} text={HOSTILE} />,
    );
    for (const tag of ["img", "script", "a", "iframe", "b"]) {
      expect(container.querySelector(tag)).toBeNull();
    }
    expect(container.querySelector("[onerror]")).toBeNull();

    expect(
      screen.getByText("<img src=x onerror=alert(1)>"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("<script>window.__pwned = true</script>"),
    ).toBeInTheDocument();
    expect(
      screen.getByText('<a href="javascript:alert(2)">click</a>'),
    ).toBeInTheDocument();
    expect(screen.getByText("<b>bold</b>")).toBeInTheDocument();
    expect(
      screen.getByText("Made on another page: javascript:alert(3)"),
    ).toBeInTheDocument();
    expect(screen.getByText("Page: javascript:alert(1)")).toBeInTheDocument();
    expect(
      screen.getByText('<iframe src="javascript:alert(4)"></iframe>'),
    ).toBeInTheDocument();
    expect(screen.getByText("[area 1,1 1x1] — x")).toBeInTheDocument();
  });

  it("does not make a box of a token that was part of the words", () => {
    const { container } = render(<FeedbackNotesView text={HOSTILE} />);
    const third = boxOf(container, 3);
    expect(third).toHaveAttribute("data-kind", "text");
    expect(third.style.left).toBe(`${(50 / 800) * 100}%`);
  });

  it("does not trust a box that is not a place: no box, and no style made of it", () => {
    const { container } = render(
      <FeedbackNotesView
        text={
          'Notes (2) · T · /p · 100x100\n\n1. "a" [area 1;display:none 2x2]\n2. "b" [area NaN,0 5x5]'
        }
      />,
    );
    expect(
      container.querySelector('[data-slot="feedback-notes-view-box"]'),
    ).toBeNull();
    expect(container.querySelector("[style*='display']")).toBeNull();
    expect(screen.getByText("Not on the map: 1, 2")).toBeInTheDocument();
  });
});

describe("FeedbackNotesView: a note's picture", () => {
  const NAME = "screenshot-20261219-101540.png";
  const PICTURE = {
    name: NAME,
    src: "blob:thumbnail-2",
    href: "/files/2/full",
  };

  /** The same notes at the standard level: the picture has a line of its own, the last under note 2. */
  const STANDARD = [
    "Notes (2) · Orders · /en/orders · 1440x900",
    "",
    '1. "Date looks wrong" [element 300,76 120x24]',
    '   - cell "29 Dec 2026", column "Due date", in the table "Orders"',
    '2. "Typo in the name?" [text 20,380 140x20]',
    '   - the text "Delivery address"',
    `   - picture: ${NAME}`,
  ].join("\n");

  /** At the shortest level: the picture ends the note's only line. */
  const SHORT = [
    "Notes (2) · Orders · /en/orders · 1440x900",
    '1. "Date looks wrong" [element 300,76 120x24] — cell "29 Dec 2026"',
    `2. "Typo in the name?" [text 20,380 140x20] — the text "Delivery address" · picture: ${NAME}`,
  ].join("\n");

  /** What the view draws for a text with no pictures given. */
  const htmlWithout = (text: string) => {
    const { container, unmount } = render(<FeedbackNotesView text={text} />);
    const html = container.innerHTML;
    unmount();
    return html;
  };

  it("shows the picture a note names as a lazy thumbnail that links to the full picture in a new tab", () => {
    const { container } = render(
      <FeedbackNotesView pictures={[PICTURE]} text={STANDARD} />,
    );
    const card = cardOf(container, 2);
    const link = within(card).getByRole("link");
    expect(link).toHaveAccessibleName(
      "The picture sent with note 2 Opens larger in a new tab",
    );
    expect(link).toHaveAttribute("href", "/files/2/full");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(link).toHaveAttribute("data-slot", "feedback-notes-view-picture");

    const img = within(link).getByRole("img", {
      name: "The picture sent with note 2",
    });
    expect(img).toHaveAttribute("src", "blob:thumbnail-2");
    expect(img).toHaveAttribute("loading", "lazy");

    // The picture is on the card, not in the fold: note 2 has no other line to fold, so it has no fold.
    expect(within(card).queryByText(`picture: ${NAME}`)).toBeNull();
    expect(card.querySelector("details")).toBeNull();
    expect(
      within(card).getByText('the text "Delivery address"'),
    ).toBeInTheDocument();
    // Note 1 names no picture.
    expect(within(cardOf(container, 1)).queryByRole("link")).toBeNull();
  });

  it("takes the picture off the end of a note's only line at the shortest level, and keeps the rest of the line", () => {
    const { container } = render(
      <FeedbackNotesView pictures={[PICTURE]} text={SHORT} />,
    );
    const card = cardOf(container, 2);
    expect(
      within(card).getByRole("img", { name: "The picture sent with note 2" }),
    ).toBeInTheDocument();
    expect(
      within(card).getByText('the text "Delivery address"'),
    ).toBeInTheDocument();
    expect(within(card).queryByText(new RegExp(NAME))).toBeNull();
  });

  it("links to the thumbnail's own address when the picture has no href", () => {
    const { container } = render(
      <FeedbackNotesView
        pictures={[{ name: NAME, src: "/files/2" }]}
        text={STANDARD}
      />,
    );
    const link = within(cardOf(container, 2)).getByRole("link");
    expect(link).toHaveAttribute("href", "/files/2");
    expect(within(link).getByRole("img")).toHaveAttribute("src", "/files/2");
  });

  it("names the picture with its alt when the app gives one, and with the label when it does not", () => {
    const { container, rerender } = render(
      <FeedbackNotesView
        pictures={[{ ...PICTURE, alt: "The address field, underlined" }]}
        text={STANDARD}
      />,
    );
    expect(within(cardOf(container, 2)).getByRole("link")).toHaveAccessibleName(
      "The address field, underlined Opens larger in a new tab",
    );
    expect(
      screen.getByRole("img", { name: "The address field, underlined" }),
    ).toBeInTheDocument();

    // An empty alt would leave the link without a name: the label is used.
    rerender(
      <FeedbackNotesView pictures={[{ ...PICTURE, alt: " " }]} text={STANDARD} />,
    );
    expect(
      screen.getByRole("img", { name: "The picture sent with note 2" }),
    ).toBeInTheDocument();
  });

  it("shows the first of two pictures with the same name", () => {
    const { container } = render(
      <FeedbackNotesView
        pictures={[
          { name: NAME, src: "blob:first" },
          { name: NAME, src: "blob:second" },
        ]}
        text={STANDARD}
      />,
    );
    expect(
      within(cardOf(container, 2)).getByRole("img"),
    ).toHaveAttribute("src", "blob:first");
  });

  it("lets the first picture of a name decide even when its address is not used: the line stays text", () => {
    render(
      <FeedbackNotesView
        pictures={[
          { name: NAME, src: "javascript:alert(1)" },
          { name: NAME, src: "blob:second" },
        ]}
        text={STANDARD}
      />,
    );
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.getByText(`picture: ${NAME}`)).toBeInTheDocument();
  });

  it("matches nothing with a picture that has an empty name", () => {
    const text = [
      "Notes (1) · T · /p · 800x600",
      "",
      '1. "x" [area 1,2 30x40]',
      "   - area 30x40 at 1,2",
      "   - picture: ",
    ].join("\n");
    const { container } = render(
      <FeedbackNotesView pictures={[{ name: "", src: "blob:x" }]} text={text} />,
    );
    expect(container.querySelector("img, a")).toBeNull();
    expect(container.innerHTML).toBe(htmlWithout(text));
  });

  it("is a tab stop with a visible focus ring, and lights the note's box like the rest of the card", () => {
    const { container } = render(
      <FeedbackNotesView pictures={[PICTURE]} text={STANDARD} />,
    );
    const link = within(cardOf(container, 2)).getByRole("link");
    expect(link).not.toHaveAttribute("tabindex");
    expect(link.className).toContain("focus-visible:ring-[3px]");
    fireEvent.focus(link);
    expect(cardOf(container, 2)).toHaveAttribute("data-active", "true");
    expect(boxOf(container, 2)).toHaveAttribute("data-active", "true");
  });

  it("draws exactly what it draws without pictures when none has the name a note gives", () => {
    for (const text of [STANDARD, SHORT]) {
      const html = htmlWithout(text);
      for (const pictures of [[], [{ ...PICTURE, name: "other.png" }]]) {
        const { container, unmount } = render(
          <FeedbackNotesView pictures={pictures} text={text} />,
        );
        expect(container.innerHTML).toBe(html);
        expect(container.querySelector("img, a")).toBeNull();
        unmount();
      }
    }
  });

  it("keeps the picture's line as text when no pictures are given", () => {
    const { container } = render(<FeedbackNotesView text={STANDARD} />);
    const card = cardOf(container, 2);
    expect(within(card).getByText("How to find it (1)")).toBeInTheDocument();
    expect(within(card).getByText(`picture: ${NAME}`)).toBeInTheDocument();
    expect(container.querySelector("img, a")).toBeNull();
  });

  it("keeps a name somebody wrote to break it as text: the item has no such picture", () => {
    const hostile = '<img src=x onerror=alert(1)>" · javascript:alert(1)';
    const text = [
      "Notes (1) · T · /p · 800x600",
      "",
      '1. "x" [area 1,2 30x40]',
      "   - area 30x40 at 1,2",
      `   - picture: ${hostile}`,
    ].join("\n");
    const { container } = render(
      <FeedbackNotesView pictures={[PICTURE]} text={text} />,
    );
    expect(container.querySelector("img, a, [onerror]")).toBeNull();
    expect(screen.getByText(`picture: ${hostile}`)).toBeInTheDocument();
  });

  it("does not use an address with a scheme that could run, show a page or leave the app: the line stays text", () => {
    const refused: { src: string; href?: string }[] = [
      { src: "blob:t", href: "javascript:alert(1)" },
      { src: "blob:t", href: " JavaScript:alert(1)" },
      { src: "blob:t", href: "java\tscript:alert(1)" },
      {
        src: "blob:t",
        href: "data:text/html,<script>alert(1)</script>",
      },
      { src: "blob:t", href: "vbscript:msgbox(1)" },
      { src: "blob:t", href: "" },
      { src: "javascript:alert(1)", href: "/full" },
      { src: "   ", href: "/full" },
      { src: "http://[bad", href: "/full" },
      // A link is never `data:`, so a `data:` thumbnail needs an href of its own.
      { src: "data:image/png;base64,iVBORw0KGgo=" },
    ];
    for (const picture of refused) {
      const { container, unmount } = render(
        <FeedbackNotesView
          pictures={[{ name: NAME, ...picture }]}
          text={STANDARD}
        />,
      );
      expect(container.querySelector("img, a")).toBeNull();
      expect(screen.getByText(`picture: ${NAME}`)).toBeInTheDocument();
      unmount();
    }
  });

  it("uses http(s), blob and relative addresses, and a data: thumbnail", () => {
    const used: { src: string; href: string }[] = [
      {
        src: "https://files.example/t.png",
        href: "https://files.example/f.png",
      },
      {
        src: "data:image/png;base64,iVBORw0KGgo=",
        href: "blob:full",
      },
      { src: "thumbs/2.png", href: "./full/2.png" },
    ];
    for (const picture of used) {
      const { container, unmount } = render(
        <FeedbackNotesView
          pictures={[{ name: NAME, ...picture }]}
          text={STANDARD}
        />,
      );
      const link = within(cardOf(container, 2)).getByRole("link");
      expect(link).toHaveAttribute("href", picture.href);
      expect(within(link).getByRole("img")).toHaveAttribute(
        "src",
        picture.src,
      );
      unmount();
    }
  });

  it("uses the address it checked: each value is read from the picture once", () => {
    // A picture whose `href` is another address the second time it is read.
    let reads = 0;
    const changing = {
      name: NAME,
      src: "blob:thumbnail-2",
      get href() {
        reads += 1;
        return reads === 1 ? "/files/2/full" : "javascript:alert(1)";
      },
    };
    const { container } = render(
      <FeedbackNotesView pictures={[changing]} text={STANDARD} />,
    );
    expect(within(cardOf(container, 2)).getByRole("link")).toHaveAttribute(
      "href",
      "/files/2/full",
    );
  });

  it("looks only at the end of a note's last line, where the writer puts the picture", () => {
    const text = [
      "Notes (1) · T · /p · 800x600",
      "",
      '1. "x" [element 1,2 30x40]',
      "   - picture: early.png",
      '   - under the heading "Totals"',
    ].join("\n");
    const { container } = render(
      <FeedbackNotesView
        pictures={[{ name: "early.png", src: "blob:early" }]}
        text={text}
      />,
    );
    expect(container.querySelector("img, a")).toBeNull();
    expect(screen.getByText("picture: early.png")).toBeInTheDocument();
  });

  it("does not read the picture's labels when no picture is shown, so a label left undefined does not break the view", () => {
    // An app that spreads its own labels object can pass a key as undefined; it only matters once a picture is shown.
    const labels = { picture: undefined, openPicture: undefined };
    const { container } = render(
      <FeedbackNotesView labels={labels} text={STANDARD} />,
    );
    expect(cardOf(container, 2)).not.toBeNull();
    expect(screen.getByText(`picture: ${NAME}`)).toBeInTheDocument();
  });

  it("names the link by what is in it, so no separator of its own comes between the picture's text and the link's words", () => {
    const { container } = render(
      <FeedbackNotesView
        pictures={[{ ...PICTURE, alt: "The address field, underlined." }]}
        text={STANDARD}
      />,
    );
    const link = within(cardOf(container, 2)).getByRole("link");
    expect(link).not.toHaveAttribute("aria-label");
    expect(link).toHaveAccessibleName(
      "The address field, underlined. Opens larger in a new tab",
    );
    // The words are in the card once: in the link, for screen readers.
    expect(
      within(cardOf(container, 2)).getAllByText("Opens larger in a new tab"),
    ).toHaveLength(1);
  });

  it("keeps the English picture text for a picture label passed as undefined", () => {
    const { container } = render(
      <FeedbackNotesView
        labels={{ picture: undefined }}
        pictures={[PICTURE]}
        text={STANDARD}
      />,
    );
    expect(
      within(cardOf(container, 2)).getByRole("img", {
        name: "The picture sent with note 2",
      }),
    ).toBeInTheDocument();
  });

  it("keeps the English link words for an openPicture label passed as undefined", () => {
    const { container } = render(
      <FeedbackNotesView
        labels={{ openPicture: undefined }}
        pictures={[PICTURE]}
        text={STANDARD}
      />,
    );
    expect(within(cardOf(container, 2)).getByRole("link")).toHaveAccessibleName(
      "The picture sent with note 2 Opens larger in a new tab",
    );
    expect(container.textContent).not.toContain("undefined");
  });

  it("keeps the English note name for a note label passed as undefined", () => {
    const { container } = render(
      <FeedbackNotesView
        labels={{ note: undefined, kinds: { text: undefined } }}
        pictures={[PICTURE]}
        text={STANDARD}
      />,
    );
    expect(
      screen.getByRole("button", { name: /^Note 2\s+Typo in the name\?/ }),
    ).toBeInTheDocument();
    expect(within(cardOf(container, 2)).getByText("Text")).toBeInTheDocument();
  });

  it("takes the picture's text and the link's words from the labels", () => {
    render(
      <FeedbackNotesView
        labels={{
          picture: "Not {0} ile gönderilen resim",
          openPicture: "Yeni sekmede büyük açılır",
        }}
        pictures={[PICTURE]}
        text={STANDARD}
      />,
    );
    expect(screen.getByRole("link")).toHaveAccessibleName(
      "Not 2 ile gönderilen resim Yeni sekmede büyük açılır",
    );
    expect(
      screen.getByRole("img", { name: "Not 2 ile gönderilen resim" }),
    ).toBeInTheDocument();
  });
});

/** The number a box or a card shows, the one `aria-hidden` span that holds the note's number. */
const numberOf = (element: HTMLElement) =>
  element.querySelector<HTMLElement>('span[aria-hidden="true"]') as HTMLElement;
const legendOf = (container: HTMLElement) =>
  container.querySelector<HTMLElement>('[data-slot="feedback-notes-view-legend"]');
const hintOf = (container: HTMLElement) =>
  container.querySelector<HTMLElement>('[data-slot="feedback-notes-view-hint"]');
/** The kinds the legend names, in the order it names them. */
const legendKinds = (container: HTMLElement) =>
  Array.from(legendOf(container)?.querySelectorAll("li") ?? []).map((item) =>
    item.getAttribute("data-kind"),
  );

const HINT =
  "Point at a card or a box: both light up. Boxes only, never a picture of the page.";

describe("FeedbackNotesView: a colour for each kind", () => {
  const TOKEN = {
    "1": "--info",
    "2": "--success",
    "3": "--warning",
  } as const;

  it("colours a box and its number by the kind of its note, and the area stays dashed", () => {
    const { container } = render(<FeedbackNotesView text={TEXT} />);
    for (const [n, token] of Object.entries(TOKEN)) {
      const box = boxOf(container, Number(n));
      expect(box.className).toContain(`var(${token})`);
      expect(box.className).not.toContain("primary");
      expect(numberOf(box).className).toContain(`var(${token})`);
      expect(numberOf(box).className).toContain("text-background");
    }
    expect(boxOf(container, 1)).toHaveClass("border-solid");
    expect(boxOf(container, 2)).toHaveClass("border-solid");
    expect(boxOf(container, 3)).toHaveClass("border-dashed");
  });

  it("colours the number on a card like the box of its note", () => {
    const { container } = render(<FeedbackNotesView text={TEXT} />);
    for (const [n, token] of Object.entries(TOKEN)) {
      const number = numberOf(cardOf(container, Number(n)));
      expect(number.className).toContain(`var(${token})`);
      expect(number.className).not.toContain("primary");
    }
  });

  it("keeps the primary colour for a note with no kind: the card of an old item, and a box that was built by hand", () => {
    const old = render(
      <FeedbackNotesView
        text={'Notes (1) · T · /p · 800x600\n\n1. "Old"\n   - cell "x"'}
      />,
    );
    expect(numberOf(cardOf(old.container, 1)).className).toContain(
      "bg-primary",
    );
    old.unmount();

    const note = (n: number, kind: "element" | null) => ({
      n,
      words: `note ${n}`,
      kind,
      path: null,
      box: { x: 10 * n, y: 10 * n, w: 100, h: 50 },
      lines: [],
    });
    const { container } = render(
      <FeedbackNotesView
        notes={{
          title: "T",
          path: "/p",
          window: { w: 800, h: 600 },
          scheme: null,
          notes: [note(1, "element"), note(2, null)],
          before: "",
          block: "built by hand",
        }}
      />,
    );
    expect(boxOf(container, 1).className).toContain("var(--info)");
    expect(boxOf(container, 2).className).toContain("border-primary/70");
    expect(numberOf(boxOf(container, 2)).className).toContain("bg-primary");
    expect(numberOf(cardOf(container, 2)).className).toContain("bg-primary");
  });

  it("lights a box in its own colour, and the area keeps its dashes", () => {
    const { container } = render(<FeedbackNotesView text={TEXT} />);
    for (const [n, token] of Object.entries(TOKEN)) {
      expect(boxOf(container, Number(n)).className).not.toContain("ring-2");
      fireEvent.mouseEnter(cardOf(container, Number(n)));
      const lit = boxOf(container, Number(n));
      expect(lit).toHaveClass("ring-2");
      expect(lit.className).toContain(`ring-[color-mix(in_oklab,var(${token})`);
      expect(lit.className).not.toContain("primary");
      fireEvent.mouseLeave(cardOf(container, Number(n)));
    }
    fireEvent.mouseEnter(cardOf(container, 3));
    expect(boxOf(container, 3)).toHaveClass("border-dashed");
  });

  it("draws a kind it does not know like a note with no kind, instead of failing", () => {
    // Plain JavaScript or data from a server can give anything; the types allow three kinds and null.
    const note = (n: number, kind: string | null) => ({
      n,
      words: `note ${n}`,
      kind: kind as "element" | null,
      path: null,
      box: { x: 10 * n, y: 10 * n, w: 100, h: 50 },
      lines: [],
    });
    const { container } = render(
      <FeedbackNotesView
        notes={{
          title: "T",
          path: "/p",
          window: { w: 800, h: 600 },
          scheme: null,
          notes: [note(1, "element"), note(2, "future-kind")],
          before: "",
          block: "built by hand",
        }}
      />,
    );
    expect(boxOf(container, 2).className).toContain("border-primary/70");
    expect(numberOf(cardOf(container, 2)).className).toContain("bg-primary");
    expect(legendKinds(container)).toEqual(["element"]);
  });

  it("lights a box with no kind in the primary colour", () => {
    const note = (n: number, kind: "area" | null) => ({
      n,
      words: `note ${n}`,
      kind,
      path: null,
      box: { x: 10 * n, y: 10 * n, w: 100, h: 50 },
      lines: [],
    });
    const { container } = render(
      <FeedbackNotesView
        notes={{
          title: "T",
          path: "/p",
          window: { w: 800, h: 600 },
          scheme: null,
          notes: [note(1, "area"), note(2, null)],
          before: "",
          block: "built by hand",
        }}
        selected={2}
      />,
    );
    expect(boxOf(container, 2)).toHaveClass("ring-primary/40");
    expect(boxOf(container, 2).className).not.toContain("var(--");
  });
});

describe("FeedbackNotesView: the legend and the hint", () => {
  it("names the kinds that have a box, in the order element, text, area, with the words of the cards", () => {
    const { container } = render(<FeedbackNotesView text={TEXT} />);
    const legend = legendOf(container) as HTMLElement;
    expect(legendKinds(container)).toEqual(["element", "text", "area"]);
    expect(
      Array.from(legend.querySelectorAll("li")).map((item) => item.textContent),
    ).toEqual(["Element", "Text", "Area"]);
  });

  it("draws each swatch like the box of its kind", () => {
    const { container } = render(<FeedbackNotesView text={TEXT} />);
    const swatches = Array.from(
      (legendOf(container) as HTMLElement).querySelectorAll("li > span"),
    );
    const colour = (element: Element) =>
      /border-\[color-mix\([^\]]+\]/.exec(element.className)?.[0];
    expect(swatches).toHaveLength(3);
    swatches.forEach((swatch, index) => {
      const box = boxOf(container, index + 1);
      expect(colour(swatch)).toBeDefined();
      expect(colour(swatch)).toBe(colour(box));
    });
    expect(swatches[2]).toHaveClass("border-dashed");
    expect(swatches[0]).toHaveClass("border-solid");
  });

  it("says each kind in the app's own words, and keeps the English for a word it did not give", () => {
    const { container } = render(
      <FeedbackNotesView
        labels={{ kinds: { element: "Öğe", area: "Alan" } }}
        text={TEXT}
      />,
    );
    expect(
      Array.from((legendOf(container) as HTMLElement).querySelectorAll("li")).map(
        (item) => item.textContent,
      ),
    ).toEqual(["Öğe", "Text", "Alan"]);
  });

  it("names a kind once, and only a kind that has a box on the map", () => {
    const one = render(
      <FeedbackNotesView
        text={[
          "Notes (2) · Orders · /en/orders · 800x600",
          "",
          '1. "a" [element 10,10 100x100]',
          '2. "b" [element 200,10 100x100]',
        ].join("\n")}
      />,
    );
    expect(legendKinds(one.container)).toEqual(["element"]);
    one.unmount();

    const other = render(
      <FeedbackNotesView
        text={[
          "Notes (3) · Orders · /en/orders · 800x600",
          "",
          '1. "on the map" [element 10,10 100x100]',
          '2. "elsewhere" · /en/customers [text 10,10 100x100]',
          '3. "no place" [area]',
        ].join("\n")}
      />,
    );
    expect(legendKinds(other.container)).toEqual(["element"]);
  });

  it("draws neither the legend nor the hint without a map", () => {
    const cases = [
      // The window is not one: the cards are all there is.
      'Notes (1) · T · /en/orders · 1x100000\n\n1. "x" [area 1,2 30x40]',
      // Every box is outside the frame.
      'Notes (1) · T · /p · 800x600\n\n1. "x" [area 5000,5000 10x10]',
      // No note has a place.
      'Notes (1) · T · /p · 800x600\n\n1. "x" [text]',
      // An item sent before notes kept their place.
      'Notes (1) · T · /p · 800x600\n\n1. "x"\n   - cell "y"',
    ];
    for (const text of cases) {
      const { container, unmount } = render(<FeedbackNotesView text={text} />);
      expect(legendOf(container)).toBeNull();
      expect(hintOf(container)).toBeNull();
      expect(container.textContent).not.toContain("Point at a card");
      unmount();
    }
  });

  it("puts the legend under the map, then the notes that are not on it, then the hint", () => {
    const { container } = render(
      <FeedbackNotesView
        text={[
          "Notes (3) · Orders · /en/orders · 800x600",
          "",
          '1. "on the map" [element 10,10 100x100]',
          '2. "elsewhere" · /en/customers [text 10,10 100x100]',
          '3. "no place" [area]',
        ].join("\n")}
      />,
    );
    const slot = (name: string) =>
      container.querySelector(`[data-slot="feedback-notes-view-${name}"]`) as Element;
    const before = (a: Element, b: Element) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(before(slot("frame"), slot("legend"))).toBe(true);
    expect(before(slot("legend"), slot("other-pages"))).toBe(true);
    expect(before(slot("other-pages"), slot("not-on-map"))).toBe(true);
    expect(before(slot("not-on-map"), slot("hint"))).toBe(true);
    expect(before(slot("hint"), cardOf(container, 1))).toBe(true);
  });

  it("hides the legend and the hint from screen readers, like the sketch they explain", () => {
    const { container } = render(<FeedbackNotesView text={TEXT} />);
    expect(legendOf(container)).toHaveAttribute("aria-hidden", "true");
    expect(hintOf(container)).toHaveAttribute("aria-hidden", "true");
    // Nothing of the legend is in the accessibility tree, and the kinds are still said by the cards, in words.
    const legend = legendOf(container) as HTMLElement;
    expect(
      screen.getAllByRole("listitem").some((item) => legend.contains(item)),
    ).toBe(false);
    expect(
      within(cardOf(container, 3)).getByText("Area"),
    ).toBeInTheDocument();
  });

  it("says how to read the map in English, in the app's words, or not at all", () => {
    const text = render(<FeedbackNotesView text={TEXT} />);
    expect(hintOf(text.container)).toHaveTextContent(HINT);
    text.unmount();

    const own = render(
      <FeedbackNotesView labels={{ hint: "Bir karta bakın" }} text={TEXT} />,
    );
    expect(hintOf(own.container)).toHaveTextContent("Bir karta bakın");
    own.unmount();

    const left = render(
      <FeedbackNotesView labels={{ hint: undefined }} text={TEXT} />,
    );
    expect(hintOf(left.container)).toHaveTextContent(HINT);
    left.unmount();

    const none = render(<FeedbackNotesView labels={{ hint: "" }} text={TEXT} />);
    expect(hintOf(none.container)).toBeNull();
    // The legend is not the hint: it stays.
    expect(legendOf(none.container)).not.toBeNull();
  });
});
