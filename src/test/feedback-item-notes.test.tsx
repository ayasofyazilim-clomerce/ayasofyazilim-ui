import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "@ayasofyazilim-clomerce/ui/components/sonner";
import {
  FeedbackItemNotes,
  type FeedbackItemNotesProps,
} from "@ayasofyazilim-clomerce/ui/custom/feedback-item-notes";
import { readFeedbackNotes } from "@ayasofyazilim-clomerce/ui/lib/feedback-item";
import { pathOf } from "@ayasofyazilim-clomerce/ui/lib/page-notes";

// Many clicks and a large tree: slow on a busy machine.
jest.setTimeout(30_000);

jest.mock("@ayasofyazilim-clomerce/ui/components/sonner", () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}));

const RECORD = "bbbbbbbb-0000-4000-8000-000000000001";
const OTHER_RECORD = "bbbbbbbb-0000-4000-8000-000000000002";

const textOf = (path: string, second: string) =>
  [
    "Two buttons and a title.",
    "",
    `Notes (3) · Orders · ${path} · 1440x900`,
    '1. "Too small" [element 40,60 80x24] — button "Print"',
    `2. "Odd title" · ${second} [area 20,10 600x48] — covering the heading "Start"`,
    `3. "Too close" · ${path} [element 130,60 80x24] — button "Send"`,
  ].join("\n");

function show(
  text: string,
  props: Partial<FeedbackItemNotesProps> = {}
): string {
  const notes = readFeedbackNotes(text);
  if (!notes) throw new Error("the text is not read");
  render(<FeedbackItemNotes notes={notes} text={text} {...props} />);
  return text;
}

const link = (n: number) =>
  screen.queryByRole("button", { name: new RegExp(`Show on page.*Note ${n}$`) });
/** The numbers of the notes with the link. */
const shownOn = () => [1, 2, 3].filter(link);

describe("Show on page", () => {
  it("is on the notes made on the page the item was sent from", async () => {
    const onShow = jest.fn();
    show(textOf("/en/orders", "/en/start"), {
      showOnPage: { path: "/en/orders", onShow },
    });
    expect(shownOn()).toEqual([1, 3]);
    await userEvent.click(link(3)!);
    expect(onShow).toHaveBeenCalledWith(expect.objectContaining({ n: 3 }));
  });

  it.each([RECORD, OTHER_RECORD])(
    "is there for a record's page, whose id the notes write as :id (%s)",
    (id) => {
      const path = `/en/orders/${id}`;
      const written = pathOf(`https://app.example${path}?tab=1#top`);
      expect(written).toBe("/en/orders/:id");
      show(textOf(written, `${written}/lines`), {
        showOnPage: { path, onShow: jest.fn() },
      });
      expect(shownOn()).toEqual([1, 3]);
    }
  );

  it("is only on the notes of that page when the first one is of another", () => {
    show(textOf("/en/orders", "/en/start"), {
      showOnPage: { path: "/en/start", onShow: jest.fn() },
    });
    expect(shownOn()).toEqual([2]);
  });

  it("is on none without `showOnPage`", () => {
    show(textOf("/en/orders", "/en/start"));
    expect(shownOn()).toEqual([]);
  });
});

describe("the text as sent", () => {
  const TEXT = textOf("/en/orders", "/en/start");

  it("is there in full, and is copied", async () => {
    const user = userEvent.setup();
    show(TEXT);
    expect(
      screen.getByRole("complementary", { name: "Notes on the page · 3" })
    ).toBeInTheDocument();
    await user.click(screen.getByText("Text as sent"));
    await user.click(screen.getByRole("button", { name: "Copy" }));
    await expect(navigator.clipboard.readText()).resolves.toBe(TEXT);
    expect(toast.success).toHaveBeenCalledWith("Text copied.");
  });

  it("says when it could not be copied", async () => {
    const user = userEvent.setup();
    jest
      .spyOn(navigator.clipboard, "writeText")
      .mockRejectedValue(new Error("no"));
    show(TEXT);
    await user.click(screen.getByText("Text as sent"));
    await user.click(screen.getByRole("button", { name: "Copy" }));
    expect(toast.error).toHaveBeenCalledWith(
      "The text could not be copied. Select it and copy it yourself."
    );
  });

  it("takes labels, the notes view's too", () => {
    show(TEXT, {
      labels: { notes: { asSent: "Metin", view: { kinds: { area: "Alan" } } } },
    });
    expect(screen.getByText("Metin")).toBeInTheDocument();
    expect(screen.getAllByText("Alan").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Element").length).toBeGreaterThan(0);
  });
});
