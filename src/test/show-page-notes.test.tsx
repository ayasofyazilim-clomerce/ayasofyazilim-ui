import {
  act,
  configure,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as React from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@ayasofyazilim-clomerce/ui/components/dialog";
import { DEFAULT_PAGE_NOTES_REPLAY_LABELS } from "@ayasofyazilim-clomerce/ui/custom/page-notes-replay";
import { showPageNotes } from "@ayasofyazilim-clomerce/ui/custom/show-page-notes";
import { describeElement } from "@ayasofyazilim-clomerce/ui/lib/page-anchors";
import {
  describePage,
  pathOf,
  type PageNote,
  type PageNotesData,
} from "@ayasofyazilim-clomerce/ui/lib/page-notes";
import { installPointerEventPolyfill } from "./helpers/canvas-test-kit";

const L = DEFAULT_PAGE_NOTES_REPLAY_LABELS;

configure({ asyncUtilTimeout: 4000 });
jest.setTimeout(30000);

beforeAll(installPointerEventPolyfill);

function stubRect(
  element: Element,
  rect: { left: number; top: number; width: number; height: number }
) {
  element.getBoundingClientRect = () =>
    ({
      ...rect,
      right: rect.left + rect.width,
      bottom: rect.top + rect.height,
      x: rect.left,
      y: rect.top,
      toJSON: () => ({}),
    }) as DOMRect;
}

function noteOf(n: number, words: string, element: Element, url?: string): PageNote {
  return {
    v: 1,
    n,
    note: words,
    kind: "element",
    url: url ?? pathOf(window.location.href),
    anchor: describeElement(element),
    at: `2026-12-21T10:00:0${n}.000Z`,
  };
}

function dataOf(notes: PageNote[]): PageNotesData {
  return { v: 1, page: describePage(), notes };
}

function buildPage() {
  document.body.innerHTML = `
    <main>
      <button id="save">Save order</button>
      <button id="cancel">Cancel order</button>
    </main>`;
  const save = document.getElementById("save") as HTMLElement;
  const cancel = document.getElementById("cancel") as HTMLElement;
  stubRect(save, { left: 100, top: 300, width: 200, height: 40 });
  stubRect(cancel, { left: 100, top: 400, width: 200, height: 40 });
  return { save, cancel };
}

function twoNotes() {
  const { save, cancel } = buildPage();
  return dataOf([noteOf(1, "Make this bigger", save), noteOf(2, "Why two?", cancel)]);
}

const bar = () => screen.findByRole("group", { name: L.bar });

beforeEach(() => {
  Element.prototype.scrollIntoView = jest.fn();
  window.scrollBy = jest.fn() as unknown as typeof window.scrollBy;
  window.history.pushState({}, "", "/");
});

afterEach(async () => {
  // A replay a test left open is closed the way a person closes it, and given the moment it takes to go.
  fireEvent.keyDown(document.body, { key: "Escape" });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  document.body.innerHTML = "";
});

describe("showPageNotes", () => {
  it("answers false, and shows nothing, for what is not notes, for none, and for notes of another page", async () => {
    const data = twoNotes();
    await expect(showPageNotes(null)).resolves.toBe(false);
    await expect(showPageNotes({ v: 1, notes: [] })).resolves.toBe(false);
    await expect(showPageNotes({ ...data, notes: [] })).resolves.toBe(false);
    await expect(
      showPageNotes({
        ...data,
        notes: data.notes.map((note) => ({ ...note, url: "/reports" })),
      })
    ).resolves.toBe(false);
    expect(document.querySelector('[data-slot="page-notes-replay"]')).toBeNull();
    expect(document.querySelector('[data-slot="mounted-overlay"]')).toBeNull();
  });

  it("answers false when it was aborted already", async () => {
    const data = twoNotes();
    const controller = new AbortController();
    controller.abort();
    await expect(showPageNotes(data, { signal: controller.signal })).resolves.toBe(false);
    expect(document.querySelector('[data-slot="page-notes-replay"]')).toBeNull();
  });

  it("shows the bar, answers true once it is closed, and takes its container away", async () => {
    const data = twoNotes();
    let shown!: Promise<boolean>;
    act(() => {
      shown = showPageNotes(data);
    });
    await bar();
    expect(screen.getByText("Note 1 of 2")).toBeInTheDocument();
    await userEvent.setup({ delay: null }).click(screen.getByRole("button", { name: L.close }));
    await expect(shown).resolves.toBe(true);
    expect(document.querySelector('[data-slot="mounted-overlay"]')).toBeNull();
    expect(document.querySelector('[data-slot="page-notes-replay"]')).toBeNull();
  });

  it("starts at the note it is given, with the labels it is given", async () => {
    const data = twoNotes();
    act(() => {
      void showPageNotes(data, {
        start: 2,
        labels: { position: "Notiz {0} von {1}", close: "Schließen" },
      });
    });
    await screen.findByText("Notiz 2 von 2");
    expect(screen.getByRole("button", { name: "Schließen" })).toBeInTheDocument();
  });

  it("shows only one replay at a time", async () => {
    const data = twoNotes();
    act(() => {
      void showPageNotes(data);
    });
    await bar();
    await expect(showPageNotes(data)).resolves.toBe(false);
    expect(document.querySelectorAll('[data-slot="page-notes-replay"]')).toHaveLength(1);
  });

  it("shows only one replay when it is called twice in the same tick", async () => {
    const data = twoNotes();
    let results!: Promise<boolean[]>;
    act(() => {
      results = Promise.all([showPageNotes(data), showPageNotes(data)]);
    });
    await bar();
    expect(document.querySelectorAll('[data-slot="page-notes-replay"]')).toHaveLength(1);
    await userEvent.setup({ delay: null }).click(screen.getByRole("button", { name: L.close }));
    await expect(results).resolves.toEqual([true, false]);
  });

  it("can be shown again after it was closed", async () => {
    const data = twoNotes();
    for (let round = 0; round < 2; round += 1) {
      let shown!: Promise<boolean>;
      act(() => {
        shown = showPageNotes(data);
      });
      await bar();
      await userEvent.setup({ delay: null }).click(screen.getByRole("button", { name: L.close }));
      await expect(shown).resolves.toBe(true);
    }
  });

  it("closes, and answers true, when it is aborted while it is shown", async () => {
    const data = twoNotes();
    const controller = new AbortController();
    let shown!: Promise<boolean>;
    act(() => {
      shown = showPageNotes(data, { signal: controller.signal });
    });
    await bar();
    act(() => controller.abort());
    await expect(shown).resolves.toBe(true);
    expect(document.querySelector('[data-slot="page-notes-replay"]')).toBeNull();
  });

  it("shows over a dialog of the page, and pressing the bar does not close that dialog", async () => {
    document.body.innerHTML = "";
    const onOpenChange = jest.fn();
    render(
      <Dialog open onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogTitle>Record</DialogTitle>
          <DialogDescription>Details</DialogDescription>
          <button type="button" id="edit">
            Edit record
          </button>
        </DialogContent>
      </Dialog>
    );
    // Radix listens for a press outside the layer after a tick.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
    const edit = document.getElementById("edit") as HTMLElement;
    stubRect(edit, { left: 100, top: 300, width: 100, height: 30 });
    const data = dataOf([noteOf(1, "Rename this", edit), noteOf(2, "And this", edit)]);
    let shown!: Promise<boolean>;
    act(() => {
      shown = showPageNotes(data);
    });
    await bar();
    const user = userEvent.setup({ delay: null, pointerEventsCheck: 0 });
    await user.click(screen.getByRole("button", { name: L.next }));
    await waitFor(() => expect(screen.getByText("Note 2 of 2")).toBeInTheDocument());
    expect(onOpenChange).not.toHaveBeenCalled();
    await user.keyboard("{Escape}");
    await expect(shown).resolves.toBe(true);
    // Escape ended the replay and was not the dialog's.
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Record" })).toBeInTheDocument();
  });
});
