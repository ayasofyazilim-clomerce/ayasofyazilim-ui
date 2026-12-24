import * as React from "react";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FeedbackItemSheet } from "@ayasofyazilim-clomerce/ui/custom/feedback-item-sheet";
import {
  FeedbackItemView,
  type FeedbackActionResult,
} from "@ayasofyazilim-clomerce/ui/custom/feedback-item-view";
import type { FeedbackItemActions } from "@ayasofyazilim-clomerce/ui/lib/feedback-access";
import { elsewhere, pendingCallback, settled } from "./helpers/feedback-answers";

/**
 * Where the keyboard focus goes when the control that had it is gone, on the
 * page and in the drawer, where Radix puts it on the drawer itself.
 */

// Many clicks through dialogs: slow on a busy machine.
jest.setTimeout(30_000);

jest.mock("@ayasofyazilim-clomerce/ui/components/sonner", () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}));

type Kind = "file" | "image";
type Callback = () => Promise<FeedbackActionResult>;

const ok: Callback = async () => ({ ok: true });
const button = (name: RegExp | string) =>
  screen.getByRole("button", { name, hidden: true });
const title = () => screen.getByRole("heading", { name: "Title" });

function setup({
  kind = "file",
  ids = [],
  inDrawer = false,
  onRemove = ok,
  onDelete = ok,
  onDeleted,
}: {
  kind?: Kind;
  ids?: string[];
  inDrawer?: boolean;
  onRemove?: Callback;
  onDelete?: Callback;
  onDeleted?: () => void;
}) {
  const view = (current: string[]) => (
    <FeedbackItemView
      item={{
        id: "item",
        title: "Title",
        text: "Text",
        [kind === "file" ? "attachments" : "images"]: current.map((id) => ({
          id,
          fileName: `${id}.txt`,
          mimeType: "text/plain",
        })),
      }}
      actions={
        {
          deleteItem: true,
          deleteFile: true,
          deleteImage: true,
          viewImages: true,
        } as FeedbackItemActions
      }
      variant={inDrawer ? "drawer" : "page"}
      locale="en"
      formatTime={String}
      // The place in the alt text changes, so the address tells them apart.
      imageHref={(id) => `/images/${id}`}
      fileHref={(id) => `/files/${id}`}
      onRemoveFile={onRemove}
      onRemoveImage={onRemove}
      onDelete={onDelete}
      onDeleted={onDeleted}
      focusAfterDeleteId="region"
    />
  );
  const page = (current: string[] | null) => (
    <>
      <main id="region" tabIndex={-1} />
      {current === null ? null : inDrawer ? (
        <FeedbackItemSheet onClose={() => {}}>{view(current)}</FeedbackItemSheet>
      ) : (
        view(current)
      )}
    </>
  );
  const { rerender } = render(page(ids));

  /** The remove button of a file or a picture, by its id. */
  const removeButton = (id: string) =>
    kind === "file"
      ? button(new RegExp(`^Remove file .*: ${id}\\.txt`))
      : document
          .querySelector(`a[href="/images/${id}"]`)!
          .parentElement!.querySelector("button")!;
  const user = userEvent.setup();
  return {
    user,
    removeButton,
    /** The app has loaded the item again; `null`: it has left the item. */
    load: async (current: string[] | null) => {
      rerender(page(current));
      await settled();
    },
    confirmRemoval: async (id: string) => {
      await user.click(removeButton(id));
      await user.click(button("Remove"));
      await settled();
    },
    confirmDelete: async () => {
      await user.click(button("More actions"));
      await user.click(screen.getByRole("menuitem", { name: "Delete" }));
      await user.click(button("Delete"));
      await settled();
    },
  };
}

describe.each([
  ["page", false],
  ["drawer", true],
])("on the %s", (_place, inDrawer) => {
  describe.each<Kind>(["file", "image"])("after removing a %s", (kind) => {
    it.each([
      ["a middle one, to the next", ["a", "b", "c"], "b", "c"],
      ["the first, to the next", ["a", "b"], "a", "b"],
      ["the last, to the one before", ["a", "b"], "b", "a"],
      ["the only one, to the title", ["a"], "a", null],
    ])("focus goes from %s", async (_name, ids, id, next) => {
      const { confirmRemoval, load, removeButton } = setup({
        kind,
        ids,
        inDrawer,
      });
      await confirmRemoval(id);
      // The row is still there, so focus is too.
      expect(removeButton(id)).toHaveFocus();
      await load(ids.filter((other) => other !== id));
      expect(next ? removeButton(next) : title()).toHaveFocus();
    });

    it("focus skips a neighbour that went with it", async () => {
      const { confirmRemoval, load, removeButton } = setup({
        kind,
        ids: ["a", "b", "c"],
        inDrawer,
      });
      await confirmRemoval("b");
      await load(["a"]);
      expect(removeButton("a")).toHaveFocus();
    });

    it("focus moves when the app has loaded the item before it answers", async () => {
      const { callback, answer } = pendingCallback<[]>();
      const { confirmRemoval, load, removeButton } = setup({
        kind,
        ids: ["a", "b"],
        inDrawer,
        onRemove: callback,
      });
      await confirmRemoval("a");
      await load(["b"]);
      expect(removeButton("b")).toHaveFocus();
      await answer({ ok: true });
      expect(removeButton("b")).toHaveFocus();
    });

    it("focus stays where the user has put it", async () => {
      const { confirmRemoval, load } = setup({
        kind,
        ids: ["a", "b"],
        inDrawer,
      });
      await confirmRemoval("a");
      act(() => button("More actions").focus());
      await load(["b"]);
      expect(button("More actions")).toHaveFocus();
    });

    it("focus is left alone when one goes that was not removed here", async () => {
      const { load, removeButton } = setup({ kind, ids: ["a", "b"], inDrawer });
      act(() => removeButton("a").focus());
      await load(["b"]);
      expect(removeButton("b")).not.toHaveFocus();
      expect(title()).not.toHaveFocus();
    });

    it("focus is left alone when the removal failed and it goes later", async () => {
      const { confirmRemoval, load, removeButton } = setup({
        kind,
        ids: ["a", "b"],
        inDrawer,
        onRemove: async () => ({ ok: false }),
      });
      await confirmRemoval("a");
      expect(removeButton("a")).toHaveFocus();
      await load(["b"]);
      expect(removeButton("b")).not.toHaveFocus();
    });
  });

  it("focus returns to the menu button when a delete is cancelled or fails", async () => {
    const { confirmDelete, user } = setup({
      inDrawer,
      onDelete: () => Promise.reject(new TypeError("Failed to fetch")),
    });
    await confirmDelete();
    expect(button("More actions")).toHaveFocus();
    await user.click(button("More actions"));
    await user.click(screen.getByRole("menuitem", { name: "Delete" }));
    await user.click(button("Cancel"));
    await settled();
    expect(button("More actions")).toHaveFocus();
  });

  it("focus goes to the app's region when a deleted item leaves", async () => {
    const { confirmDelete, load } = setup({ inDrawer });
    const region = document.getElementById("region");
    await confirmDelete();
    expect(region).not.toHaveFocus();
    await load(null);
    expect(region).toHaveFocus();
  });

  it("focus goes there too when the item leaves before the answer", async () => {
    const { callback, answer } = pendingCallback<[]>();
    const { confirmDelete, load } = setup({ inDrawer, onDelete: callback });
    await confirmDelete();
    await load(null);
    expect(document.getElementById("region")).not.toHaveFocus();
    await answer({ ok: true });
    expect(document.getElementById("region")).toHaveFocus();
  });

  it("focus stays where the user has put it when a deleted item leaves", async () => {
    const { callback, answer } = pendingCallback<[]>();
    const { confirmDelete, load } = setup({ inDrawer, onDelete: callback });
    await confirmDelete();
    await load(null);
    const other = elsewhere();
    other.focus();
    await answer({ ok: true });
    expect(other).toHaveFocus();
  });

  it("focus is left alone when an item leaves that was not deleted", async () => {
    const { load } = setup({ inDrawer });
    await load(null);
    expect(document.getElementById("region")).not.toHaveFocus();
  });
});

it("focus on the drawer itself, where Radix puts it, counts as lost", async () => {
  const { confirmRemoval, load, removeButton } = setup({
    ids: ["a", "b"],
    inDrawer: true,
  });
  await confirmRemoval("a");
  act(() => screen.getByRole("dialog").focus());
  await load(["b"]);
  expect(removeButton("b")).toHaveFocus();
});

describe("while the confirm dialog is still closing", () => {
  // jsdom runs no animation, so a second dialog stands in for the exit.
  it("focus waits for its end", async () => {
    const { confirmRemoval, load, removeButton } = setup({ ids: ["a", "b"] });
    await confirmRemoval("a");
    const closing = document.createElement("div");
    closing.dataset.slot = "alert-dialog-content";
    closing.tabIndex = -1;
    document.body.append(closing);
    closing.focus();

    await load(["b"]);
    expect(closing).toHaveFocus();
    await act(async () => closing.remove());
    expect(removeButton("b")).toHaveFocus();
  });
});

describe("FeedbackItemSheet", () => {
  it("is named, and closes with its button and with Escape", async () => {
    const onClose = jest.fn();
    const user = userEvent.setup();
    const { rerender } = render(
      <FeedbackItemSheet onClose={onClose}>Item</FeedbackItemSheet>
    );
    expect(screen.getByRole("dialog", { name: "Feedback" })).toHaveClass(
      "w-full",
      "sm:max-w-2xl"
    );
    await user.click(button("Close"));
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(2);

    rerender(
      <FeedbackItemSheet wide title="Bildirim" closeLabel="Kapat" onClose={onClose}>
        Item
      </FeedbackItemSheet>
    );
    expect(screen.getByRole("dialog", { name: "Bildirim" })).toHaveClass(
      "sm:max-w-[1000px]"
    );
    expect(button("Kapat")).toBeInTheDocument();
  });
});
