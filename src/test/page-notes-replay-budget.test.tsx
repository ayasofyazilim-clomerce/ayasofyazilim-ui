import { act, configure, fireEvent, render, screen } from "@testing-library/react";
import * as React from "react";

import { PageNotesReplay } from "@ayasofyazilim-clomerce/ui/custom/page-notes-replay";
import * as anchors from "@ayasofyazilim-clomerce/ui/lib/page-anchors";
import { pathOf, type PageNote } from "@ayasofyazilim-clomerce/ui/lib/page-notes";

jest.mock("@ayasofyazilim-clomerce/ui/lib/page-anchors", () => {
  const actual = jest.requireActual("@ayasofyazilim-clomerce/ui/lib/page-anchors");
  return { ...actual, findAnchor: jest.fn(() => null) };
});

configure({ asyncUtilTimeout: 4000 });

const findAnchor = anchors.findAnchor as unknown as jest.Mock;

function missingNotes(count: number): PageNote[] {
  return Array.from({ length: count }, (_, at) => ({
    v: 1,
    n: at + 1,
    note: `Note ${at + 1}`,
    kind: "element" as const,
    url: pathOf(window.location.href),
    anchor: {
      kind: "element",
      selector: `#missing-${at}`,
      role: "button",
      name: `Missing ${at}`,
    } as unknown as PageNote["anchor"],
    at: "2026-12-21T10:00:00.000Z",
  }));
}

/** Changes the page every `every` milliseconds for `total` (or until `done` says so), the way a page that keeps rendering does. */
async function churn(total: number, every: number, done?: () => boolean) {
  const started = Date.now();
  const holder = document.createElement("div");
  document.body.append(holder);
  let round = 0;
  while (Date.now() - started < total) {
    holder.textContent = `round ${(round += 1)}`;
    if (done?.()) return;
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, every));
    });
  }
}

beforeEach(() => {
  document.body.innerHTML = "<main><h1>Orders</h1></main>";
  window.history.pushState({}, "", "/");
  Element.prototype.scrollIntoView = jest.fn();
  findAnchor.mockReset();
  findAnchor.mockImplementation(() => null);
});

afterEach(() => {
  document.body.innerHTML = "";
});

describe("PageNotesReplay: what the search costs", () => {
  it("looks for every note, however many, while the page keeps changing", async () => {
    const notes = missingNotes(50);
    render(<PageNotesReplay notes={notes} searchFor={60_000} onClose={jest.fn()} />);
    const looked = () => new Set(findAnchor.mock.calls.map((call) => call[0])).size;
    // Not how fast (that depends on the machine): that the last ones are reached while the page keeps changing, which a
    // pass that started over with the same few every time would never do.
    await churn(12_000, 100, () => looked() === 50);
    expect(looked()).toBe(50);
  }, 20_000);

  it("looks again, once searchFor is over, only for the shown note and only now and then", async () => {
    const notes = missingNotes(3);
    render(<PageNotesReplay notes={notes} searchFor={1000} onClose={jest.fn()} />);
    await churn(1400, 50);
    const during = findAnchor.mock.calls.length;
    const settled = new Set(findAnchor.mock.calls.map((call) => call[0]));
    expect(settled.size).toBe(3);
    findAnchor.mockClear();
    await churn(2400, 50);
    // Only the shown note, and at most twice in two and a half seconds (a pause that doubles after each look).
    const after = findAnchor.mock.calls;
    expect(after.length).toBeLessThanOrEqual(2);
    expect(after.every((call) => call[0] === notes[0]?.anchor)).toBe(true);
    expect(during).toBeGreaterThanOrEqual(3);
  });

  it("stops looking for the others when searchFor is over, however slow a look is, and looks for a note when the bar steps to it", async () => {
    findAnchor.mockImplementation(() => {
      const until = Date.now() + 40;
      while (Date.now() < until) {
        // A look that takes a while, as on a big page.
      }
      return null;
    });
    const notes = missingNotes(10);
    render(<PageNotesReplay notes={notes} searchFor={150} onClose={jest.fn()} />);
    await churn(1500, 50);
    const looked = () => new Set(findAnchor.mock.calls.map((call) => call[0]));
    expect(looked().size).toBeLessThan(10);
    expect(looked().has(notes[9]?.anchor)).toBe(false);
    for (let step = 0; step < 9; step += 1) {
      fireEvent.click(screen.getByRole("button", { name: "Next note" }));
    }
    await churn(1500, 50, () => looked().has(notes[9]?.anchor));
    expect(looked().has(notes[9]?.anchor)).toBe(true);
    findAnchor.mockImplementation(() => null);
  }, 15_000);

  it("does not look at all on a page that does not change, once searchFor is over", async () => {
    const notes = missingNotes(2);
    render(<PageNotesReplay notes={notes} searchFor={200} onClose={jest.fn()} />);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 700));
    });
    findAnchor.mockClear();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 2000));
    });
    expect(findAnchor).not.toHaveBeenCalled();
  });
});
