import fs from "fs";
import path from "path";
import React from "react";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  FeedbackLauncher,
  type FeedbackAttachmentAction,
  type FeedbackAttachmentTool,
  type FeedbackDetail,
  type FeedbackLauncherProps,
  type FeedbackSubmitResult,
} from "../custom/feedback-launcher";
import { composeFeedbackText } from "@ayasofyazilim-clomerce/ui/lib/feedback-compose";

/**
 * The launcher is a round button that opens a panel: a popover on a wide screen, a bottom sheet on a narrow one. The
 * draft lives above the panel, so closing it loses nothing. Every image, whichever way it comes (picker, paste, drop,
 * a tool, an edit), goes through the same count, size and type checks.
 */

// Typing, uploading and menus take many steps; a slow machine running the whole suite needs more than the default 5s.
jest.setTimeout(30000);

let viewportWidth = 1024;
let urlSeed = 0;

beforeEach(() => {
  viewportWidth = 1024;
  urlSeed = 0;
  window.matchMedia = ((query: string) => {
    const maxWidth = /max-width:\s*(\d+)px/.exec(query);
    return {
      matches: maxWidth ? viewportWidth <= Number(maxWidth[1]) : false,
      media: query,
      onchange: null,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      addListener: jest.fn(),
      removeListener: jest.fn(),
      dispatchEvent: jest.fn(),
    };
  }) as unknown as typeof window.matchMedia;
  URL.createObjectURL = jest.fn(() => `blob:preview-${++urlSeed}`);
  URL.revokeObjectURL = jest.fn();
});

/** An image file of `size` bytes, without allocating them: `size` is read-only on File, so it is redefined. */
function image(name: string, size = 100, type = "image/png"): File {
  const file = new File(["x"], name, { type });
  Object.defineProperty(file, "size", { value: size });
  return file;
}

function setup(props: Partial<FeedbackLauncherProps> = {}) {
  const onSubmit = jest.fn().mockResolvedValue(undefined);
  // applyAccept off: the input's `accept` would drop a wrong type before the launcher can say why.
  const user = userEvent.setup({ applyAccept: false, delay: null });
  const view = render(<FeedbackLauncher onSubmit={onSubmit} {...props} />);
  return { onSubmit, user, ...view };
}

async function openPanel(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Send feedback" }));
  return screen.findByRole("dialog");
}

async function fillIn(
  user: ReturnType<typeof userEvent.setup>,
  text = "Grid freezes when I sort."
) {
  await user.type(screen.getByLabelText("What happened?"), text);
}

function fileInput() {
  const input = document.querySelector<HTMLInputElement>(
    "[data-slot='feedback-launcher-file-input']"
  );
  if (!input) throw new Error("no file input");
  return input;
}

async function addByPicker(
  user: ReturnType<typeof userEvent.setup>,
  ...files: File[]
) {
  await user.upload(fileInput(), files);
  // The dropzone reads the chosen files in a promise chain; let it finish before anyone looks at the strip.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function strip() {
  return screen.queryByRole("list", { name: "Attachments" });
}

function thumbnails() {
  return within(strip() ?? document.body).queryAllByRole("img");
}

describe("FeedbackLauncher: the button and the panel", () => {
  it("shows a round button and no panel until it is pressed", () => {
    setup();
    const button = screen.getByRole("button", { name: "Send feedback" });
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("opens a named dialog from the button, and Esc closes it and gives focus back", async () => {
    const { user } = setup();
    const button = screen.getByRole("button", { name: "Send feedback" });
    const dialog = await openPanel(user);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(dialog).toHaveAccessibleName("Send feedback");
    expect(dialog).toHaveAttribute("data-slot", "popover-content");

    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute("aria-expanded", "false");
  });

  it("puts focus on the text box when it opens", async () => {
    const { user } = setup();
    await openPanel(user);
    expect(screen.getByLabelText("What happened?")).toHaveFocus();
  });

  it("is a bottom sheet on a narrow screen", async () => {
    viewportWidth = 500;
    const { user } = setup();
    const dialog = await openPanel(user);
    expect(dialog).toHaveAttribute("data-side", "bottom");
    expect(dialog).toHaveAttribute("data-slot", "sheet-content");
    expect(dialog).toHaveAccessibleName("Send feedback");
    expect(screen.getByLabelText("What happened?")).toBeInTheDocument();
  });

  it("stays open on a click outside, like a chat window, unless asked to close", async () => {
    const first = setup();
    await openPanel(first.user);
    await first.user.click(document.body);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    first.unmount();

    const second = setup({ closeOnOutsideInteraction: true });
    await openPanel(second.user);
    await second.user.click(document.body);
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );
  });

  it("keeps the draft when the panel is closed and opened again", async () => {
    const { user } = setup();
    await openPanel(user);
    await fillIn(user);
    await addByPicker(user, image("shot.png"));
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );

    await openPanel(user);
    expect(screen.getByLabelText("What happened?")).toHaveValue(
      "Grid freezes when I sort."
    );
    expect(thumbnails()).toHaveLength(1);
  });

  it("has no Cancel button: the close button closes and keeps the draft", async () => {
    const { user } = setup();
    await openPanel(user);
    expect(
      screen.queryByRole("button", { name: "Cancel" })
    ).not.toBeInTheDocument();
    await fillIn(user);
    await user.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );
    await openPanel(user);
    expect(screen.getByLabelText("What happened?")).toHaveValue(
      "Grid freezes when I sort."
    );
  });

  it("shows the page as a chip only when a context is passed, named for screen readers and with a tooltip", async () => {
    const first = setup({ context: "/en/stock" });
    await openPanel(first.user);
    expect(screen.getByText("/en/stock", { exact: false })).toBeInTheDocument();
    expect(screen.getByText("Page:")).toBeInTheDocument();
    const chip = document.querySelector(
      "[data-slot='feedback-launcher-context']"
    );
    expect(chip).toHaveAttribute("title", "Sent with your feedback");
    expect(chip).toHaveTextContent("Page: /en/stock Sent with your feedback");
    first.unmount();

    const second = setup();
    await openPanel(second.user);
    expect(screen.queryByText("Page:")).not.toBeInTheDocument();
  });
});

describe("FeedbackLauncher: where the button sits", () => {
  const button = () => screen.getByRole("button", { name: "Send feedback" });

  it("is fixed at the bottom right by default, with the panel opening upward toward the edge", async () => {
    const { user } = setup();
    expect(button()).toHaveClass("fixed", "right-4", "z-40");
    expect(button()).not.toHaveClass("left-4");
    const dialog = await openPanel(user);
    expect(dialog).toHaveAttribute("data-side", "top");
    expect(dialog).toHaveAttribute("data-align", "end");
  });

  it("can be fixed at the bottom left", async () => {
    const { user } = setup({ placement: "bottom-left" });
    expect(button()).toHaveClass("fixed", "left-4");
    expect(button()).not.toHaveClass("right-4");
    const dialog = await openPanel(user);
    expect(dialog).toHaveAttribute("data-side", "top");
    expect(dialog).toHaveAttribute("data-align", "start");
  });

  it("can be fixed at the top, and the panel then opens downward", async () => {
    const { user } = setup({ placement: "top-right" });
    expect(button()).toHaveClass("fixed", "top-4", "right-4");
    expect(button()).not.toHaveClass("bottom-4");
    const dialog = await openPanel(user);
    expect(dialog).toHaveAttribute("data-side", "bottom");
    expect(dialog).toHaveAttribute("data-align", "end");
  });

  it("can sit inline, in a header, where it is rendered, not fixed to the screen", async () => {
    const { user } = setup({ placement: "inline", className: "ms-2" });
    expect(button()).not.toHaveClass("fixed");
    expect(button()).toHaveClass("ms-2");
    const dialog = await openPanel(user);
    expect(dialog).toHaveAttribute("data-side", "bottom");
    expect(dialog).toHaveAttribute("data-align", "end");
  });

  it("lets the panel's side and alignment be chosen", async () => {
    const { user } = setup({
      placement: "inline",
      panelSide: "left",
      panelAlign: "start",
    });
    const dialog = await openPanel(user);
    expect(dialog).toHaveAttribute("data-side", "left");
    expect(dialog).toHaveAttribute("data-align", "start");
  });

  it("opens from the app's own button, which is then inline", async () => {
    const { user } = setup({
      trigger: <button type="button">Feedback</button>,
    });
    expect(
      screen.queryByRole("button", { name: "Send feedback" })
    ).not.toBeInTheDocument();
    const own = screen.getByRole("button", { name: "Feedback" });
    expect(own).not.toHaveClass("fixed");
    expect(own).toHaveAttribute("aria-expanded", "false");

    await user.click(own);
    const dialog = await screen.findByRole("dialog");
    expect(own).toHaveAttribute("aria-expanded", "true");
    expect(dialog).toHaveAttribute("data-side", "bottom");

    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );
    expect(own).toHaveFocus();
  });

  it("is a bottom sheet on a narrow screen wherever the button is", async () => {
    viewportWidth = 500;
    const { user } = setup({ placement: "inline" });
    const dialog = await openPanel(user);
    expect(dialog).toHaveAttribute("data-side", "bottom");
    expect(dialog).toHaveAttribute("data-slot", "sheet-content");
  });

  it("keeps an inline button in place while a tool hides the panel, so the header does not shift", async () => {
    let finish: (file: File | null) => void = () => {};
    const run: FeedbackAttachmentTool["run"] = (context) => {
      context.hidePanel();
      return new Promise((resolve) => (finish = resolve));
    };
    const { user } = setup({
      placement: "inline",
      attachmentTools: [{ id: "snip", label: "Tool snip", run }],
    });
    await openPanel(user);
    await user.click(screen.getByRole("button", { name: "Tool snip" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );
    expect(button()).toBeInTheDocument();
    await act(async () => finish(null));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });
});

describe("FeedbackLauncher: sending", () => {
  it("cannot send until there is text, and spaces alone are not text", async () => {
    const { user } = setup();
    await openPanel(user);
    const send = screen.getByRole("button", { name: "Send" });
    expect(send).toBeDisabled();
    await user.type(screen.getByLabelText("What happened?"), "   ");
    expect(send).toBeDisabled();
    await user.type(screen.getByLabelText("What happened?"), "It froze.");
    expect(send).toBeEnabled();
  });

  it("sends the trimmed draft and the images once, then says thank you", async () => {
    const { user, onSubmit } = setup({
      visibilityOptions: [
        { value: "Private", label: "Only me and admins" },
        { value: "Public", label: "Everyone in my firm" },
      ],
      defaultVisibility: "Private",
    });
    await openPanel(user);
    await fillIn(user, "  Grid freezes{Enter}It froze. ");
    const shot = image("shot.png");
    await addByPicker(user, shot);
    await user.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByText("Thank you, we got it")).toBeVisible();
    expect(screen.getByText("Sent: Grid freezes")).toBeInTheDocument();
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith(
      {
        title: "Grid freezes",
        text: "Grid freezes\nIt froze.",
        visibility: "Private",
        details: [],
      },
      [shot],
      []
    );
  });

  it("sends the visibility that was chosen", async () => {
    const { user, onSubmit } = setup({
      visibilityOptions: [
        { value: "Private", label: "Only me and admins" },
        { value: "Public", label: "Everyone in my firm", description: "Colleagues can read it" },
      ],
      defaultVisibility: "Private",
    });
    await openPanel(user);
    await user.click(
      screen.getByRole("button", {
        name: "Who can see this? Only me and admins",
      })
    );
    expect(
      await screen.findByRole("menuitemradio", { name: "Only me and admins" })
    ).toBeChecked();
    await user.click(
      screen.getByRole("menuitemradio", { name: /Everyone in my firm/ })
    );
    expect(
      screen.getByRole("button", {
        name: "Who can see this? Everyone in my firm",
      })
    ).toBeInTheDocument();
    await fillIn(user);
    await user.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByText("Thank you, we got it");
    expect(onSubmit.mock.calls[0][0].visibility).toBe("Public");
  });

  it("shows no visibility choice for fewer than two options", async () => {
    const { user } = setup({
      visibilityOptions: [{ value: "Private", label: "Only me" }],
    });
    await openPanel(user);
    expect(
      screen.queryByRole("button", { name: /Who can see this/ })
    ).not.toBeInTheDocument();
  });

  it("starts a fresh draft on Send another", async () => {
    const { user } = setup();
    await openPanel(user);
    await fillIn(user);
    await addByPicker(user, image("shot.png"));
    await user.click(screen.getByRole("button", { name: "Send" }));
    await user.click(await screen.findByRole("button", { name: "Send another" }));
    expect(screen.getByLabelText("What happened?")).toHaveValue("");
    expect(thumbnails()).toHaveLength(0);
  });

  it("starts clean the next time after a finished send is closed", async () => {
    const { user } = setup();
    await openPanel(user);
    await fillIn(user);
    await user.click(screen.getByRole("button", { name: "Send" }));
    await user.click(await screen.findByRole("button", { name: "Done" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );
    await openPanel(user);
    expect(screen.getByLabelText("What happened?")).toHaveValue("");
  });

  it("disables the form while sending and ignores a second press", async () => {
    let finish: () => void = () => {};
    const onSubmit = jest.fn(
      () => new Promise<void>((resolve) => (finish = resolve))
    );
    const { user } = setup({ onSubmit });
    await openPanel(user);
    await fillIn(user);
    await user.click(screen.getByRole("button", { name: "Send" }));
    const sending = await screen.findByRole("button", { name: "Sending…" });
    expect(sending).toBeDisabled();
    expect(screen.getByLabelText("What happened?")).toBeDisabled();
    fireEvent.submit(screen.getByLabelText("What happened?").closest("form")!);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    await act(async () => finish());
    expect(await screen.findByText("Thank you, we got it")).toBeVisible();
  });

  it("keeps the draft and shows the error when nothing saved, and can send again", async () => {
    const onSubmit = jest
      .fn()
      .mockRejectedValueOnce(new Error("The server said no."))
      .mockResolvedValueOnce(undefined);
    const { user } = setup({ onSubmit });
    await openPanel(user);
    await fillIn(user);
    await addByPicker(user, image("shot.png"));
    await user.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The server said no."
    );
    expect(screen.getByLabelText("What happened?")).toHaveValue("Grid freezes when I sort.");
    expect(thumbnails()).toHaveLength(1);

    await user.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByText("Thank you, we got it")).toBeVisible();
    // Nothing was saved the first time, so sending again is the first save, not a duplicate.
    expect(onSubmit).toHaveBeenCalledTimes(2);
  });

  it("says the default message when the rejection has none", async () => {
    const onSubmit = jest.fn().mockRejectedValue("boom");
    const { user } = setup({ onSubmit });
    await openPanel(user);
    await fillIn(user);
    await user.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Your feedback could not be sent. Try again."
    );
  });
});

describe("FeedbackLauncher: images that fail to upload", () => {
  async function sendWithTwoImages(
    props: Partial<FeedbackLauncherProps>,
    failedIndexes = [1]
  ) {
    const files = [image("a.png"), image("b.png")];
    const onSubmit = jest.fn().mockResolvedValue({
      ref: { itemId: 7 },
      failed: failedIndexes.map((i) => files[i]),
    });
    const view = setup({ onSubmit, ...props });
    await openPanel(view.user);
    await fillIn(view.user);
    await addByPicker(view.user, ...files);
    await view.user.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByText(
      "Your feedback was saved, but some images could not be uploaded."
    );
    return { ...view, files, onSubmit };
  }

  it("says the item saved, shows only the failed images and offers Retry", async () => {
    const onRetry = jest.fn();
    await sendWithTwoImages({ onRetry });
    // A thumbnail's preview URL is made in an effect, so the image shows a moment after the list.
    await waitFor(() =>
      expect(thumbnails().map((img) => img.getAttribute("alt"))).toEqual([
        "b.png",
      ])
    );
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Done" })).toBeInTheDocument();
  });

  it("retries through onRetry with the saved ref and the failed files, and never sends the item again", async () => {
    const onRetry = jest.fn().mockResolvedValue(undefined);
    const { user, onSubmit, files } = await sendWithTwoImages({ onRetry });
    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("Thank you, we got it")).toBeVisible();
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onRetry).toHaveBeenCalledWith({ itemId: 7 }, [files[1]], []);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("keeps the images that still fail and retries them again, still without a second item", async () => {
    const onRetry = jest.fn();
    const { user, onSubmit, files } = await sendWithTwoImages({ onRetry });
    onRetry.mockResolvedValueOnce({ failed: [files[1]] });
    onRetry.mockResolvedValueOnce({});

    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The images could not be uploaded. Try again."
    );
    expect(thumbnails()).toHaveLength(1);

    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Thank you, we got it")).toBeVisible();
    expect(onRetry).toHaveBeenCalledTimes(2);
    expect(onRetry).toHaveBeenLastCalledWith({ itemId: 7 }, [files[1]], []);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("shows the message of a retry that rejects", async () => {
    const onRetry = jest.fn().mockRejectedValue(new Error("Network is down."));
    const { user, onSubmit } = await sendWithTwoImages({ onRetry });
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Network is down."
    );
    expect(screen.getByRole("button", { name: "Retry" })).toBeEnabled();
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("has no Retry button without onRetry, and Done starts a fresh draft", async () => {
    const { user } = await sendWithTwoImages({});
    expect(
      screen.queryByRole("button", { name: "Retry" })
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.getByLabelText("What happened?")).toHaveValue("");
  });

  it("keeps the failed images through a close and an open", async () => {
    const onRetry = jest.fn();
    const { user } = await sendWithTwoImages({ onRetry });
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );
    await openPanel(user);
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });
});

describe("FeedbackLauncher: adding images", () => {
  it("adds images from the picker and counts them", async () => {
    const { user } = setup();
    await openPanel(user);
    expect(screen.queryByText("0/5 images")).not.toBeInTheDocument();
    await addByPicker(user, image("a.png"), image("b.jpg", 100, "image/jpeg"));
    expect(thumbnails().map((img) => img.getAttribute("alt"))).toEqual([
      "a.png",
      "b.jpg",
    ]);
    expect(screen.getByText("2/5 images")).toBeInTheDocument();
  });

  it("adds a pasted image, and leaves a paste that carries text alone", async () => {
    const { user } = setup();
    await openPanel(user);
    const textarea = screen.getByLabelText("What happened?");

    fireEvent.paste(textarea, {
      clipboardData: { files: [image("pasted.png")], types: ["Files"] },
    });
    expect(thumbnails()).toHaveLength(1);

    const textPaste = fireEvent.paste(textarea, {
      clipboardData: {
        files: [image("from-a-document.png")],
        types: ["text/plain", "Files"],
      },
    });
    expect(textPaste).toBe(true); // not prevented: the text pastes as usual
    expect(thumbnails()).toHaveLength(1);
  });

  it("adds images that are dropped on the panel", async () => {
    const { user } = setup();
    await openPanel(user);
    const dropzone = document.querySelector(
      "[data-slot='feedback-launcher-dropzone']"
    )!;
    fireEvent.drop(dropzone, {
      dataTransfer: { files: [image("dropped.png")], types: ["Files"] },
    });
    await waitFor(() => expect(thumbnails()).toHaveLength(1));
    expect(thumbnails()[0]).toHaveAttribute("alt", "dropped.png");
  });

  it("turns away a wrong type and an oversize image inline, in words, and keeps the good one", async () => {
    const { user } = setup({ maxImageBytes: 2 * 1024 * 1024 });
    await openPanel(user);
    await addByPicker(
      user,
      image("notes.pdf", 100, "application/pdf"),
      image("huge.png", 3 * 1024 * 1024),
      image("ok.png")
    );
    expect(thumbnails().map((img) => img.getAttribute("alt"))).toEqual([
      "ok.png",
    ]);
    expect(
      screen.getByText("notes.pdf is not an image type that can be sent.")
    ).toBeInTheDocument();
    expect(screen.getByText("huge.png is larger than 2 MB.")).toBeInTheDocument();
  });

  it("stops at the most images and says so", async () => {
    const { user } = setup({ maxImages: 2 });
    await openPanel(user);
    await addByPicker(user, image("1.png"), image("2.png"), image("3.png"));
    expect(thumbnails()).toHaveLength(2);
    expect(
      screen.getByText("You can add at most 2 images.")
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add image" })).toBeDisabled();
  });

  it("takes only the types it was told to accept", async () => {
    const { user } = setup({ acceptedImageTypes: ["image/png"] });
    await openPanel(user);
    await addByPicker(user, image("a.jpg", 100, "image/jpeg"), image("b.png"));
    expect(thumbnails().map((img) => img.getAttribute("alt"))).toEqual([
      "b.png",
    ]);
    expect(fileInput()).toHaveAttribute("accept", "image/png");
  });

  it("removes an image from the strip and frees its preview", async () => {
    const { user } = setup();
    await openPanel(user);
    await addByPicker(user, image("a.png"), image("b.png"));
    await user.click(screen.getByRole("button", { name: "Remove a.png" }));
    expect(thumbnails().map((img) => img.getAttribute("alt"))).toEqual([
      "b.png",
    ]);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:preview-1");
    expect(screen.getByText("1/5 images")).toBeInTheDocument();
  });

  it("frees the previews when it unmounts", async () => {
    const { user, unmount } = setup();
    await openPanel(user);
    await addByPicker(user, image("a.png"));
    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:preview-1");
  });
});

describe("FeedbackLauncher: attachment tools", () => {
  function tool(
    run: FeedbackAttachmentTool["run"],
    id = "snip"
  ): FeedbackAttachmentTool {
    return { id, label: `Tool ${id}`, run };
  }

  it("adds what a tool makes through the same checks as a picked image", async () => {
    const good = image("capture.png");
    const huge = image("huge.png", 5000);
    const pdf = image("doc.pdf", 100, "application/pdf");
    const run = jest.fn().mockResolvedValue([good, huge, pdf]);
    const { user } = setup({
      attachmentTools: [tool(run)],
      maxImageBytes: 1000,
    });
    await openPanel(user);
    await user.click(screen.getByRole("button", { name: "Tool snip" }));

    await waitFor(() => expect(thumbnails()).toHaveLength(1));
    expect(thumbnails()[0]).toHaveAttribute("alt", "capture.png");
    expect(screen.getByText(/huge\.png is larger than/)).toBeInTheDocument();
    expect(screen.getByText(/doc\.pdf is not an image type/)).toBeInTheDocument();
  });

  it("holds a tool's files to the count: one file or many, never past the most", async () => {
    const run = jest
      .fn()
      .mockResolvedValue([image("1.png"), image("2.png"), image("3.png")]);
    const { user } = setup({ attachmentTools: [tool(run)], maxImages: 2 });
    await openPanel(user);
    await addByPicker(user, image("0.png"));
    await user.click(screen.getByRole("button", { name: "Tool snip" }));
    await waitFor(() => expect(thumbnails()).toHaveLength(2));
    expect(screen.getByText("You can add at most 2 images.")).toBeInTheDocument();
  });

  it("takes a single file as well as a list, and nothing when the tool resolves null", async () => {
    const run = jest
      .fn()
      .mockResolvedValueOnce(image("single.png"))
      .mockResolvedValueOnce(null);
    const { user } = setup({ attachmentTools: [tool(run)] });
    await openPanel(user);
    await user.click(screen.getByRole("button", { name: "Tool snip" }));
    await waitFor(() => expect(thumbnails()).toHaveLength(1));
    await user.click(screen.getByRole("button", { name: "Tool snip" }));
    await waitFor(() => expect(run).toHaveBeenCalledTimes(2));
    expect(thumbnails()).toHaveLength(1);
  });

  it("hands the tool the images in the strip, and hides the panel and the button until it is done", async () => {
    let finish: (file: File | null) => void = () => {};
    const seen: { files: File[] }[] = [];
    const run: FeedbackAttachmentTool["run"] = (context) => {
      seen.push({ files: context.files });
      context.hidePanel();
      return new Promise((resolve) => (finish = resolve));
    };
    const { user } = setup({ attachmentTools: [tool(run)] });
    await openPanel(user);
    await fillIn(user);
    const existing = image("existing.png");
    await addByPicker(user, existing);
    await user.click(screen.getByRole("button", { name: "Tool snip" }));

    // Neither the button nor the panel is in the screen while the tool works, so a capture does not show them.
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );
    expect(
      screen.queryByRole("button", { name: "Send feedback" })
    ).not.toBeInTheDocument();
    expect(seen[0]?.files).toEqual([existing]);

    await act(async () => finish(image("capture.png")));
    const dialog = await screen.findByRole("dialog");
    expect(
      screen.getByRole("button", { name: "Send feedback" })
    ).toBeInTheDocument();
    // The draft came through, and the new image joined the old one.
    expect(within(dialog).getByLabelText("What happened?")).toHaveValue("Grid freezes when I sort.");
    expect(thumbnails().map((img) => img.getAttribute("alt"))).toEqual([
      "existing.png",
      "capture.png",
    ]);
  });

  it("brings the panel back, with a message, when a tool fails without showing it", async () => {
    const run: FeedbackAttachmentTool["run"] = async (context) => {
      context.hidePanel();
      throw new Error("permission denied");
    };
    const { user } = setup({ attachmentTools: [tool(run)] });
    await openPanel(user);
    await fillIn(user);
    await user.click(screen.getByRole("button", { name: "Tool snip" }));
    expect(await screen.findByText("Tool snip did not work. Try again.")).toBeVisible();
    expect(screen.getByLabelText("What happened?")).toHaveValue("Grid freezes when I sort.");
  });

  it("disables sending while a tool works", async () => {
    let finish: (file: File | null) => void = () => {};
    const run: FeedbackAttachmentTool["run"] = () =>
      new Promise((resolve) => (finish = resolve));
    const { user } = setup({ attachmentTools: [tool(run)] });
    await openPanel(user);
    await fillIn(user);
    await user.click(screen.getByRole("button", { name: "Tool snip" }));
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
    await act(async () => finish(null));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Send" })).toBeEnabled()
    );
  });

  it("puts the tools that do not fit in a more menu, counted not measured", async () => {
    const run = jest.fn().mockResolvedValue(null);
    const { user } = setup({
      attachmentTools: [tool(run, "one"), tool(run, "two"), tool(run, "three")],
      maxVisibleTools: 2,
    });
    await openPanel(user);
    expect(screen.getByRole("button", { name: "Add image" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tool one" })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Tool two" })
    ).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "More attachment tools" })
    );
    await user.click(await screen.findByRole("menuitem", { name: "Tool three" }));
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("has no more menu when every tool fits", async () => {
    const { user } = setup({
      attachmentTools: [tool(jest.fn().mockResolvedValue(null))],
    });
    await openPanel(user);
    expect(
      screen.queryByRole("button", { name: "More attachment tools" })
    ).not.toBeInTheDocument();
  });
});

describe("FeedbackLauncher: details from a tool", () => {
  function detail(id: string, text: string, label = `Detail ${id}`): FeedbackDetail {
    return { id, label, text, data: { id } };
  }
  function tool(
    run: FeedbackAttachmentTool["run"],
    id = "notes"
  ): FeedbackAttachmentTool {
    return { id, label: `Tool ${id}`, run };
  }

  it("shows what a tool added as a chip under the text, and hands it to onSubmit with the draft", async () => {
    const run = jest
      .fn()
      .mockResolvedValue({ details: [detail("a", "Notes (1)\n\n1. one")] });
    const { user, onSubmit } = setup({ attachmentTools: [tool(run)] });
    await openPanel(user);
    await fillIn(user, "Dates look wrong");
    await user.click(screen.getByRole("button", { name: "Tool notes" }));

    const list = await screen.findByRole("list", { name: "Added to your feedback" });
    expect(within(list).getByText("Detail a")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByText("Thank you, we got it");
    const [draft] = onSubmit.mock.calls[0];
    expect(draft.details).toEqual([detail("a", "Notes (1)\n\n1. one")]);
    expect(composeFeedbackText(draft)).toBe(
      "Dates look wrong\n\nNotes (1)\n\n1. one"
    );
    // The details are not folded into `text`: the app decides how to send them.
    expect(draft.text).toBe("Dates look wrong");
  });

  it("lets a tool resolve files and details together, and a plain file as before", async () => {
    const shot = image("area.png");
    const run = jest
      .fn()
      .mockResolvedValue({ files: [shot], details: [detail("a", "x")] });
    const { user } = setup({ attachmentTools: [tool(run)] });
    await openPanel(user);
    await user.click(screen.getByRole("button", { name: "Tool notes" }));
    await waitFor(() => expect(thumbnails()).toHaveLength(1));
    expect(screen.getByText("Detail a")).toBeInTheDocument();
  });

  it("hands the tool what it added before and how many characters are left for it", async () => {
    const seen: { details: FeedbackDetail[]; textBudget: number }[] = [];
    const run = jest.fn(async (ctx) => {
      seen.push({ details: ctx.details, textBudget: ctx.textBudget });
      return { details: [detail("a", "x".repeat(100))] };
    });
    const { user } = setup({
      attachmentTools: [tool(run)],
      textMaxLength: 1000,
    });
    await openPanel(user);
    await fillIn(user, "Hello");
    await user.click(screen.getByRole("button", { name: "Tool notes" }));
    await screen.findByText("Detail a");
    await user.click(screen.getByRole("button", { name: "Tool notes" }));
    await waitFor(() => expect(seen).toHaveLength(2));
    // 1000, less the 5 typed, less the 2 that separate the text from the detail.
    expect(seen[0]).toEqual({ details: [], textBudget: 993 });
    // Its own details are free for it: its result replaces them.
    expect(seen[1]?.details.map((d) => d.id)).toEqual(["a"]);
    expect(seen[1]?.textBudget).toBe(993);
  });

  it("replaces a tool's earlier details when it runs again, in place, and removes them when it resolves none", async () => {
    const run = jest
      .fn()
      .mockResolvedValueOnce({ details: [detail("a", "first"), detail("b", "second")] })
      .mockResolvedValueOnce({ details: [detail("a", "first, changed")] })
      .mockResolvedValueOnce({ details: [] });
    const { user } = setup({ attachmentTools: [tool(run)] });
    await openPanel(user);
    const press = () => user.click(screen.getByRole("button", { name: "Tool notes" }));
    await press();
    await screen.findByText("Detail b");
    await press();
    await waitFor(() =>
      expect(screen.queryByText("Detail b")).not.toBeInTheDocument()
    );
    expect(screen.getByText("Detail a")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "View: Detail a" }));
    expect(screen.getByText("first, changed")).toBeInTheDocument();
    await press();
    await waitFor(() =>
      expect(screen.queryByText("Detail a")).not.toBeInTheDocument()
    );
    expect(
      screen.queryByRole("list", { name: "Added to your feedback" })
    ).not.toBeInTheDocument();
  });

  it("takes a single file from another window as a file, not as a result object", async () => {
    // A File made in an iframe is not an instance of this window's File.
    const frame = document.createElement("iframe");
    document.body.appendChild(frame);
    const OtherFile = (frame.contentWindow as unknown as { File: typeof File }).File;
    const foreign = new OtherFile(["x"], "from-frame.png", { type: "image/png" });
    expect(foreign instanceof File).toBe(false);
    const run = jest.fn().mockResolvedValue(foreign);
    const { user } = setup({ attachmentTools: [tool(run)] });
    await openPanel(user);
    await user.click(screen.getByRole("button", { name: "Tool notes" }));
    await waitFor(() => expect(thumbnails()).toHaveLength(1));
    frame.remove();
  });

  it("keeps what a tool added before when it resolves a file and no details", async () => {
    const run = jest
      .fn()
      .mockResolvedValueOnce({ details: [detail("a", "x")] })
      .mockResolvedValueOnce({ files: [image("more.png")] });
    const { user } = setup({ attachmentTools: [tool(run)] });
    await openPanel(user);
    const press = () => user.click(screen.getByRole("button", { name: "Tool notes" }));
    await press();
    await screen.findByText("Detail a");
    await press();
    await waitFor(() => expect(thumbnails()).toHaveLength(1));
    expect(screen.getByText("Detail a")).toBeInTheDocument();
  });

  it("keeps the details of two tools apart, and Edit runs the tool that made it", async () => {
    const runA = jest.fn().mockResolvedValue({ details: [detail("a", "from a")] });
    const runB = jest.fn().mockResolvedValue({ details: [detail("b", "from b")] });
    const { user } = setup({
      attachmentTools: [tool(runA, "one"), tool(runB, "two")],
    });
    await openPanel(user);
    await user.click(screen.getByRole("button", { name: "Tool one" }));
    await screen.findByText("Detail a");
    await user.click(screen.getByRole("button", { name: "Tool two" }));
    await screen.findByText("Detail b");

    await user.click(screen.getByRole("button", { name: "Edit: Detail b" }));
    await waitFor(() => expect(runB).toHaveBeenCalledTimes(2));
    expect(runA).toHaveBeenCalledTimes(1);
  });

  it("views the text of a detail unrendered and hides it again", async () => {
    const run = jest.fn().mockResolvedValue({
      details: [detail("a", "Notes (1)\n<b>not markup</b>")],
    });
    const { user } = setup({ attachmentTools: [tool(run)] });
    await openPanel(user);
    await user.click(screen.getByRole("button", { name: "Tool notes" }));
    await screen.findByText("Detail a");
    const view = screen.getByRole("button", { name: "View: Detail a" });
    expect(view).toHaveAttribute("aria-expanded", "false");
    await user.click(view);
    expect(view).toHaveAttribute("aria-expanded", "true");
    const body = document.getElementById(view.getAttribute("aria-controls")!)!;
    expect(body.textContent).toBe("Notes (1)\n<b>not markup</b>");
    expect(body.querySelector("b")).toBeNull();
    await user.click(view);
    expect(document.getElementById(view.getAttribute("aria-controls")!)).toBeNull();
  });

  it("removes a detail, so it is not sent", async () => {
    const run = jest.fn().mockResolvedValue({ details: [detail("a", "x")] });
    const { user, onSubmit } = setup({ attachmentTools: [tool(run)] });
    await openPanel(user);
    await fillIn(user);
    await user.click(screen.getByRole("button", { name: "Tool notes" }));
    await screen.findByText("Detail a");
    await user.click(screen.getByRole("button", { name: "Remove: Detail a" }));
    expect(screen.queryByText("Detail a")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByText("Thank you, we got it");
    expect(onSubmit.mock.calls[0][0].details).toEqual([]);
  });

  it("counts the details toward the limit, and shows the count only while there are details", async () => {
    const run = jest.fn().mockResolvedValue({ details: [detail("a", "x".repeat(40))] });
    const { user } = setup({ attachmentTools: [tool(run)], textMaxLength: 100 });
    await openPanel(user);
    await fillIn(user, "Hello");
    expect(document.querySelector("[data-slot='feedback-launcher-count']")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Tool notes" }));
    await screen.findByText("Detail a");
    // 5 + a blank line (2) + 40
    expect(
      document.querySelector("[data-slot='feedback-launcher-count']")
    ).toHaveTextContent("47/100");
    // The text box can take only what is left.
    expect(screen.getByLabelText("What happened?")).toHaveAttribute("maxlength", "58");
  });

  it("refuses details that do not fit, with a notice naming the tool, and keeps what was there", async () => {
    const run = jest
      .fn()
      .mockResolvedValueOnce({ details: [detail("a", "small")] })
      .mockResolvedValueOnce({ details: [detail("a", "x".repeat(500))] });
    const { user } = setup({ attachmentTools: [tool(run)], textMaxLength: 100 });
    await openPanel(user);
    await fillIn(user, "Hello");
    const press = () => user.click(screen.getByRole("button", { name: "Tool notes" }));
    await press();
    await screen.findByText("Detail a");
    await press();
    expect(
      await screen.findByText(/What Tool notes added does not fit in the message/)
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "View: Detail a" }));
    expect(screen.getByText("small")).toBeInTheDocument();
  });

  it("does not send while the text and the details together are over the limit", async () => {
    const run = jest.fn().mockResolvedValue({ details: [detail("a", "x".repeat(60))] });
    const { user, onSubmit } = setup({ attachmentTools: [tool(run)], textMaxLength: 100 });
    await openPanel(user);
    await user.click(screen.getByRole("button", { name: "Tool notes" }));
    await screen.findByText("Detail a");
    // A person can paste past the box's own limit; the launcher still must not send it.
    const box = screen.getByLabelText("What happened?");
    fireEvent.change(box, { target: { value: "y".repeat(80) } });
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
    fireEvent.change(box, { target: { value: "y".repeat(30) } });
    expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByText("Thank you, we got it");
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("still needs the person's own words: details alone do not enable Send", async () => {
    const run = jest.fn().mockResolvedValue({ details: [detail("a", "x")] });
    const { user } = setup({ attachmentTools: [tool(run)] });
    await openPanel(user);
    await user.click(screen.getByRole("button", { name: "Tool notes" }));
    await screen.findByText("Detail a");
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
  });

  it("starts a fresh draft with no details after Send another and after Done", async () => {
    const run = jest.fn().mockResolvedValue({ details: [detail("a", "x")] });
    const { user } = setup({ attachmentTools: [tool(run)] });
    await openPanel(user);
    await fillIn(user);
    await user.click(screen.getByRole("button", { name: "Tool notes" }));
    await screen.findByText("Detail a");
    await user.click(screen.getByRole("button", { name: "Send" }));
    await user.click(await screen.findByRole("button", { name: "Send another" }));
    expect(screen.queryByText("Detail a")).not.toBeInTheDocument();
  });

  it("keeps the details through a close and an open of the panel", async () => {
    const run = jest.fn().mockResolvedValue({ details: [detail("a", "x")] });
    const { user } = setup({ attachmentTools: [tool(run)] });
    await openPanel(user);
    await user.click(screen.getByRole("button", { name: "Tool notes" }));
    await screen.findByText("Detail a");
    await user.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await openPanel(user);
    expect(screen.getByText("Detail a")).toBeInTheDocument();
  });

  it("keeps a tool that needs no room usable with a full strip, and tells it how many images are left", async () => {
    const seen: number[] = [];
    const run = jest.fn(async (ctx) => {
      seen.push(ctx.filesLeft);
      return { details: [detail("a", "x")] };
    });
    const { user } = setup({
      attachmentTools: [
        { ...tool(run), needsFileRoom: false },
        { ...tool(jest.fn().mockResolvedValue(null), "plain") },
      ],
      maxImages: 2,
    });
    await openPanel(user);
    await user.click(screen.getByRole("button", { name: "Tool notes" }));
    await screen.findByText("Detail a");
    await addByPicker(user, image("one.png"), image("two.png"));
    await waitFor(() => expect(thumbnails()).toHaveLength(2));
    // The ordinary tool, like "Add image", has nothing to add to a full strip.
    expect(screen.getByRole("button", { name: "Tool plain" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Tool notes" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Tool notes" }));
    await waitFor(() => expect(seen).toEqual([2, 0]));
  });

  it("tells the tool a budget with the separator already taken off", async () => {
    let budget = -1;
    const probe = jest.fn(async (ctx) => {
      budget = ctx.textBudget;
      return null;
    });
    const { user } = setup({
      attachmentTools: [tool(probe, "probe")],
      textMaxLength: 50,
    });
    await openPanel(user);
    await fillIn(user, "x".repeat(10));
    await user.click(screen.getByRole("button", { name: "Tool probe" }));
    // 50, less 10 typed, less the 2 that separate the text from a detail.
    await waitFor(() => expect(budget).toBe(38));
  });

  it("takes a detail of exactly the budget, and refuses one more", async () => {
    const sizes = [38, 39];
    const run = jest.fn(async () => ({
      details: [detail("a", "y".repeat(sizes.shift() as number))],
    }));
    const { user } = setup({ attachmentTools: [tool(run)], textMaxLength: 50 });
    await openPanel(user);
    await fillIn(user, "x".repeat(10));
    await user.click(screen.getByRole("button", { name: "Tool notes" }));
    await screen.findByText("Detail a");
    expect(
      document.querySelector("[data-slot='feedback-launcher-count']")
    ).toHaveTextContent("50/50");
    expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Tool notes" }));
    expect(
      await screen.findByText(/What Tool notes added does not fit/)
    ).toBeInTheDocument();
  });

  it("counts the trimmed text, which is what is sent", async () => {
    const run = jest.fn().mockResolvedValue({ details: [detail("a", "z".repeat(10))] });
    const { user, onSubmit } = setup({ attachmentTools: [tool(run)], textMaxLength: 60 });
    await openPanel(user);
    // 5 letters and 45 spaces: 50 typed, 5 sent.
    fireEvent.change(screen.getByLabelText("What happened?"), {
      target: { value: `hello${" ".repeat(45)}` },
    });
    await user.click(screen.getByRole("button", { name: "Tool notes" }));
    await screen.findByText("Detail a");
    expect(screen.queryByText(/does not fit/)).not.toBeInTheDocument();
    expect(
      document.querySelector("[data-slot='feedback-launcher-count']")
    ).toHaveTextContent("17/60");
    await user.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByText("Thank you, we got it");
    expect(composeFeedbackText(onSubmit.mock.calls[0][0]).length).toBe(17);
  });

  it("says why Send is off when over the limit, in a live region that is always there", async () => {
    const run = jest.fn().mockResolvedValue({ details: [detail("a", "x".repeat(20))] });
    const { user } = setup({ attachmentTools: [tool(run)], textMaxLength: 60 });
    await openPanel(user);
    await user.click(screen.getByRole("button", { name: "Tool notes" }));
    await screen.findByText("Detail a");
    const region = document.querySelector("[role='status']") as HTMLElement;
    expect(region).toHaveAttribute("aria-live", "polite");
    expect(screen.queryByText(/characters too many/)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("What happened?"), {
      target: { value: "y".repeat(50) },
    });
    // 50 + 2 + 20 = 72 against 60.
    const message = await screen.findByText("12 characters too many. Shorten your text or remove something.");
    expect(region).toContainElement(message);
    const send = screen.getByRole("button", { name: "Send" });
    expect(send).toBeDisabled();
    expect(send).toHaveAttribute("aria-describedby", message.id);
    fireEvent.change(screen.getByLabelText("What happened?"), {
      target: { value: "y".repeat(30) },
    });
    expect(screen.queryByText(/characters too many/)).not.toBeInTheDocument();
    expect(send).not.toHaveAttribute("aria-describedby");
  });

  it("moves focus to the chip that takes its place when one is removed, or to the text box after the last", async () => {
    const run = jest.fn().mockResolvedValue({
      details: [detail("a", "1"), detail("b", "2"), detail("c", "3")],
    });
    const { user } = setup({ attachmentTools: [tool(run)] });
    await openPanel(user);
    await user.click(screen.getByRole("button", { name: "Tool notes" }));
    await screen.findByText("Detail c");
    await user.click(screen.getByRole("button", { name: "Remove: Detail b" }));
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "View: Detail c" })
    );
    await user.click(screen.getByRole("button", { name: "Remove: Detail c" }));
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "View: Detail a" })
    );
    await user.click(screen.getByRole("button", { name: "Remove: Detail a" }));
    expect(document.activeElement).toBe(screen.getByLabelText("What happened?"));
  });

  it("points the View button at the text only while it is shown", async () => {
    const run = jest.fn().mockResolvedValue({ details: [detail("a", "x")] });
    const { user } = setup({ attachmentTools: [tool(run)] });
    await openPanel(user);
    await user.click(screen.getByRole("button", { name: "Tool notes" }));
    await screen.findByText("Detail a");
    const view = screen.getByRole("button", { name: "View: Detail a" });
    expect(view).not.toHaveAttribute("aria-controls");
    await user.click(view);
    expect(document.getElementById(view.getAttribute("aria-controls")!)).not.toBeNull();
  });

  it("keeps the details of two tools that use the same id, each under its own tool", async () => {
    const runA = jest.fn().mockResolvedValue({ details: [detail("summary", "from one", "Summary one")] });
    const runB = jest.fn().mockResolvedValue({ details: [detail("summary", "from two", "Summary two")] });
    const spy = jest.spyOn(console, "error").mockImplementation(() => undefined);
    const { user, onSubmit } = setup({
      attachmentTools: [tool(runA, "one"), tool(runB, "two")],
    });
    await openPanel(user);
    await fillIn(user);
    await user.click(screen.getByRole("button", { name: "Tool one" }));
    await screen.findByText("Summary one");
    await user.click(screen.getByRole("button", { name: "Tool two" }));
    await screen.findByText("Summary two");
    expect(screen.getByText("Summary one")).toBeInTheDocument();
    // Two chips with the same id must not share a React key.
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
    await user.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByText("Thank you, we got it");
    expect(onSubmit.mock.calls[0][0].details.map((d: FeedbackDetail) => d.label)).toEqual([
      "Summary one",
      "Summary two",
    ]);
  });

  it("keeps the last of two details with the same id in one result, so no two chips share a key", async () => {
    const run = jest.fn().mockResolvedValue({
      details: [detail("a", "first", "First"), detail("a", "second", "Second")],
    });
    const spy = jest.spyOn(console, "error").mockImplementation(() => undefined);
    const { user } = setup({ attachmentTools: [tool(run)] });
    await openPanel(user);
    await user.click(screen.getByRole("button", { name: "Tool notes" }));
    await screen.findByText("Second");
    expect(screen.queryByText("First")).not.toBeInTheDocument();
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("keys the chips by tool and id together, so ids that join to the same text do not collide", async () => {
    const runA = jest.fn().mockResolvedValue({ details: [detail("b:c", "from a", "Chip one")] });
    const runB = jest.fn().mockResolvedValue({ details: [detail("c", "from a:b", "Chip two")] });
    const spy = jest.spyOn(console, "error").mockImplementation(() => undefined);
    const { user } = setup({ attachmentTools: [tool(runA, "a"), tool(runB, "a:b")] });
    await openPanel(user);
    await user.click(screen.getByRole("button", { name: "Tool a" }));
    await screen.findByText("Chip one");
    await user.click(screen.getByRole("button", { name: "Tool a:b" }));
    await screen.findByText("Chip two");
    expect(screen.getByText("Chip one")).toBeInTheDocument();
    const complaints = spy.mock.calls.filter((call) => String(call[0]).includes("same key"));
    spy.mockRestore();
    expect(complaints).toHaveLength(0);
  });

  it("reads a result with details as a result even when it also has the shape of a file", async () => {
    const run = jest.fn().mockResolvedValue({
      name: "n",
      size: 1,
      type: "t",
      details: [detail("a", "kept")],
    });
    const { user } = setup({ attachmentTools: [tool(run)] });
    await openPanel(user);
    await user.click(screen.getByRole("button", { name: "Tool notes" }));
    await screen.findByText("Detail a");
    expect(thumbnails()).toHaveLength(0);
    expect(screen.queryByText(/not an image type/)).not.toBeInTheDocument();
  });

  // The fixtures differ from a file in what reading them as one would do. With a type that is not an image, the file shape
  // would be refused and the made file lost. With an empty list of files, and a detail to wait for, the file shape would
  // add a thumbnail that the result does not have, and lose the detail. Each fails when the shape of a file is checked
  // before the files and the details.
  it("reads a result with files as a result even when it also has the shape of a file", async () => {
    const run = jest.fn().mockResolvedValue({
      name: "n",
      size: 1,
      type: "application/pdf",
      files: [image("made.png")],
    });
    const { user } = setup({ attachmentTools: [tool(run)] });
    await openPanel(user);
    await user.click(screen.getByRole("button", { name: "Tool notes" }));
    await waitFor(() => expect(thumbnails()).toHaveLength(1));
    expect(screen.queryByText(/not an image type/)).not.toBeInTheDocument();
  });

  it("reads a result with an empty list of files and a detail as a result, not as a file", async () => {
    const run = jest.fn().mockResolvedValue({
      name: "n",
      size: 1,
      type: "image/png",
      files: [],
      details: [detail("a", "real")],
    });
    const { user } = setup({ attachmentTools: [tool(run)] });
    await openPanel(user);
    await user.click(screen.getByRole("button", { name: "Tool notes" }));
    await screen.findByText("Detail a");
    expect(thumbnails()).toHaveLength(0);
    expect(screen.queryByText(/not an image type|did not work/)).not.toBeInTheDocument();
  });

  it("shows no chip for a detail whose text is only white space", async () => {
    const run = jest.fn().mockResolvedValue({
      details: [detail("blank", " \n\t "), detail("a", "real")],
    });
    const { user } = setup({ attachmentTools: [tool(run)] });
    await openPanel(user);
    await user.click(screen.getByRole("button", { name: "Tool notes" }));
    await screen.findByText("Detail a");
    expect(screen.queryByText("Detail blank")).not.toBeInTheDocument();
  });

  it("does nothing for a tool that resolves an empty object", async () => {
    const run = jest.fn().mockResolvedValue({});
    const { user } = setup({ attachmentTools: [tool(run)] });
    await openPanel(user);
    await user.click(screen.getByRole("button", { name: "Tool notes" }));
    await waitFor(() => expect(run).toHaveBeenCalled());
    expect(thumbnails()).toHaveLength(0);
    expect(screen.queryByText(/not an image type|did not work/)).not.toBeInTheDocument();
  });

  it("words the chip's buttons with the labels that are passed", async () => {
    const run = jest.fn().mockResolvedValue({ details: [detail("a", "x")] });
    const { user } = setup({
      attachmentTools: [tool(run)],
      labels: {
        detailsGroup: "Eklenenler",
        detailView: "Göster",
        detailEdit: "Düzenle",
        detailRemove: "Kaldır",
        detailAction: "{1}: {0}",
        characterCount: "{0} / {1}",
      },
    });
    await openPanel(user);
    await fillIn(user, "ab");
    await user.click(screen.getByRole("button", { name: "Tool notes" }));
    expect(await screen.findByRole("list", { name: "Eklenenler" })).toBeInTheDocument();
    for (const name of ["Detail a: Göster", "Detail a: Düzenle", "Detail a: Kaldır"]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
    expect(
      document.querySelector("[data-slot='feedback-launcher-count']")
    ).toHaveTextContent("5 / 4000");
  });
});

describe("FeedbackLauncher: attachment actions", () => {
  function action(run: FeedbackAttachmentAction["run"]): FeedbackAttachmentAction {
    return { id: "draw", label: "Draw", run };
  }

  async function withOneImage(
    run: FeedbackAttachmentAction["run"],
    props: Partial<FeedbackLauncherProps> = {}
  ) {
    const view = setup({ attachmentActions: [action(run)], ...props });
    await openPanel(view.user);
    const original = image("shot.png");
    await addByPicker(view.user, original);
    return { ...view, original };
  }

  it("replaces the image in place with the edited one", async () => {
    const edited = image("shot-drawn.png");
    const run = jest.fn().mockResolvedValue(edited);
    const { user, original } = await withOneImage(run);
    await user.click(screen.getByRole("button", { name: "Draw: shot.png" }));

    await waitFor(() =>
      expect(thumbnails().map((img) => img.getAttribute("alt"))).toEqual([
        "shot-drawn.png",
      ])
    );
    expect(run.mock.calls[0][0]).toBe(original);
    expect(screen.getByText("1/5 images")).toBeInTheDocument();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:preview-1");
  });

  it("does not count an edit toward the most images, so a full strip can still be edited", async () => {
    const run = jest.fn().mockResolvedValue(image("shot-drawn.png"));
    const { user } = await withOneImage(run, { maxImages: 1 });
    await user.click(screen.getByRole("button", { name: "Draw: shot.png" }));
    await waitFor(() =>
      expect(thumbnails()[0]).toHaveAttribute("alt", "shot-drawn.png")
    );
    expect(screen.queryByText(/at most/)).not.toBeInTheDocument();
  });

  it("still checks the size of the edit, and keeps the original when it fails", async () => {
    const run = jest.fn().mockResolvedValue(image("shot-drawn.png", 5000));
    const { user } = await withOneImage(run, { maxImageBytes: 1000 });
    await user.click(screen.getByRole("button", { name: "Draw: shot.png" }));
    expect(
      await screen.findByText(/shot-drawn\.png is larger than/)
    ).toBeInTheDocument();
    expect(thumbnails().map((img) => img.getAttribute("alt"))).toEqual([
      "shot.png",
    ]);
  });

  it("still checks the type of the edit, and keeps the original when it fails", async () => {
    const run = jest
      .fn()
      .mockResolvedValue(image("shot.pdf", 100, "application/pdf"));
    const { user } = await withOneImage(run);
    await user.click(screen.getByRole("button", { name: "Draw: shot.png" }));
    expect(
      await screen.findByText(/shot\.pdf is not an image type/)
    ).toBeInTheDocument();
    expect(thumbnails()[0]).toHaveAttribute("alt", "shot.png");
  });

  it("leaves the image alone when the action resolves null or fails", async () => {
    const run = jest
      .fn()
      .mockResolvedValueOnce(null)
      .mockRejectedValueOnce(new Error("closed"));
    const { user } = await withOneImage(run);
    await user.click(screen.getByRole("button", { name: "Draw: shot.png" }));
    await waitFor(() => expect(run).toHaveBeenCalledTimes(1));
    expect(thumbnails()[0]).toHaveAttribute("alt", "shot.png");

    await user.click(screen.getByRole("button", { name: "Draw: shot.png" }));
    expect(
      await screen.findByText("Draw did not work. Try again.")
    ).toBeInTheDocument();
    expect(thumbnails()[0]).toHaveAttribute("alt", "shot.png");
  });

  it("sends the edited image, not the original", async () => {
    const edited = image("shot-drawn.png");
    const run = jest.fn().mockResolvedValue(edited);
    const { user, onSubmit } = await withOneImage(run);
    await user.click(screen.getByRole("button", { name: "Draw: shot.png" }));
    await waitFor(() =>
      expect(thumbnails()[0]).toHaveAttribute("alt", "shot-drawn.png")
    );
    await fillIn(user);
    await user.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByText("Thank you, we got it");
    expect(onSubmit.mock.calls[0][1]).toEqual([edited]);
  });

  it("shows no action button when none is passed", async () => {
    const { user } = setup();
    await openPanel(user);
    await addByPicker(user, image("shot.png"));
    expect(
      screen.queryByRole("button", { name: /: shot\.png/ })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Remove shot.png" })
    ).toBeInTheDocument();
  });
});

describe("FeedbackLauncher: texts", () => {
  it("speaks English by default", async () => {
    const { user } = setup({ context: "/en/stock" });
    await openPanel(user);
    expect(screen.getByLabelText("What happened?")).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText("What happened, and what did you expect?")
    ).toBeInTheDocument();
    for (const name of ["Add image", "Send", "Close"]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
    expect(screen.getByText("Ctrl+Enter to send")).toBeInTheDocument();
    await addByPicker(user, image("a.png"));
    expect(screen.getByText("1/5 images")).toBeInTheDocument();
  });

  it("uses the labels that are passed, and no English where one was replaced", async () => {
    const { user } = setup({
      context: "/tr/ekip",
      suggestions: [{ label: "Fikrim var", text: "Fikrim: " }],
      visibilityOptions: [
        { value: "Private", label: "Sadece ben" },
        { value: "Public", label: "Herkes" },
      ],
      labels: {
        open: "Geri bildirim gönder",
        title: "Geri bildirim",
        textField: "Ne oldu?",
        textPlaceholder: "Ne oldu, ne bekliyordunuz?",
        suggestions: "Başlangıçlar",
        addImage: "Görsel ekle",
        imageCount: "{0}/{1} görsel",
        visibility: "Kim görebilir?",
        send: "Gönder",
        sendHint: "Göndermek için Ctrl+Enter",
        page: "Sayfa:",
        pageAuto: "Geri bildirimle gider",
        close: "Kapat",
        attachments: "Ekler",
      },
    });
    await user.click(
      screen.getByRole("button", { name: "Geri bildirim gönder" })
    );
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveAccessibleName("Geri bildirim");
    expect(screen.getByLabelText("Ne oldu?")).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText("Ne oldu, ne bekliyordunuz?")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("group", { name: "Başlangıçlar" })
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Görsel ekle" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Gönder" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Kapat" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Kim görebilir? Sadece ben" })
    ).toBeInTheDocument();
    expect(screen.getByText("Göndermek için Ctrl+Enter")).toBeInTheDocument();
    expect(screen.getByText("Sayfa:")).toBeInTheDocument();
    expect(
      document.querySelector("[data-slot='feedback-launcher-context']")
    ).toHaveAttribute("title", "Geri bildirimle gider");
    for (const english of ["Add image", "Send", "Close"]) {
      expect(
        screen.queryByRole("button", { name: english })
      ).not.toBeInTheDocument();
    }
    expect(screen.queryByText("Ctrl+Enter to send")).not.toBeInTheDocument();
    await addByPicker(user, image("a.png"));
    expect(screen.getByText("1/5 görsel")).toBeInTheDocument();
  });

  it("leaves the keyboard hint out when its text is empty", async () => {
    const { user } = setup({ labels: { sendHint: "" } });
    await openPanel(user);
    expect(screen.queryByText(/Enter to send/)).not.toBeInTheDocument();
  });

  it("names a thumbnail's action with the passed template", async () => {
    const run = jest.fn().mockResolvedValue(null);
    const { user } = setup({
      attachmentActions: [{ id: "draw", label: "Çiz", run }],
      labels: { actionOnFile: "{1} dosyasında {0}" },
    });
    await openPanel(user);
    await addByPicker(user, image("shot.png"));
    expect(
      screen.getByRole("button", { name: "shot.png dosyasında Çiz" })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Çiz: shot.png" })
    ).not.toBeInTheDocument();
  });

  it("words a rejection with the passed texts and size units", async () => {
    const { user } = setup({
      maxImageBytes: 2 * 1024 * 1024,
      labels: {
        rejectedSize: "{0} büyük: en çok {1}.",
        sizeUnits: ["Bayt", "KB", "MB", "GB", "TB"],
      },
    });
    await openPanel(user);
    await addByPicker(user, image("büyük.png", 3 * 1024 * 1024));
    expect(screen.getByText("büyük.png büyük: en çok 2 MB.")).toBeInTheDocument();
  });

  it("does not read a value with a dollar sign as a replacement pattern", async () => {
    const { user } = setup();
    await openPanel(user);
    await addByPicker(user, image("$&-1.pdf", 100, "application/pdf"));
    expect(
      screen.getByText("$&-1.pdf is not an image type that can be sent.")
    ).toBeInTheDocument();
  });
});

describe("FeedbackLauncher: the title", () => {
  /** Types `typed`, sends, and gives back the draft `onSubmit` was called with. */
  async function draftFor(
    typed: string,
    props: Partial<FeedbackLauncherProps> = {}
  ) {
    const { user, onSubmit } = setup(props);
    await openPanel(user);
    await user.type(screen.getByLabelText("What happened?"), typed);
    await user.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByText("Thank you, we got it");
    return onSubmit.mock.calls[0][0] as { title: string; text: string };
  }

  it("has no title field, only the one text box", async () => {
    const { user } = setup();
    await openPanel(user);
    expect(screen.queryByLabelText("Title")).not.toBeInTheDocument();
    expect(screen.getAllByRole("textbox")).toHaveLength(1);
  });

  it("makes the title from the first line of the text, and the text keeps all of it", async () => {
    const draft = await draftFor(
      "Grid freezes{Enter}It froze when I sorted."
    );
    expect(draft.title).toBe("Grid freezes");
    expect(draft.text).toBe("Grid freezes\nIt froze when I sorted.");
  });

  it("skips blank lines and collapses the spaces in it", async () => {
    const draft = await draftFor("{Enter}{Enter}  Grid    freezes  {Enter}more");
    expect(draft.title).toBe("Grid freezes");
  });

  it("cuts a long first line on a word, with an ellipsis, within the limit", async () => {
    const draft = await draftFor("word ".repeat(30));
    expect(draft.title.length).toBeLessThanOrEqual(80);
    expect(draft.title.endsWith("word…")).toBe(true);
    expect(draft.text).toBe("word ".repeat(30).trim());
  });

  it("cuts a first word that is longer than the limit at the limit", async () => {
    const draft = await draftFor("x".repeat(100));
    expect(draft.title).toBe(`${"x".repeat(79)}…`);
  });

  it("takes the limit from titleMaxLength", async () => {
    const draft = await draftFor("Grid freezes after sorting", {
      titleMaxLength: 20,
    });
    expect(draft.title).toBe("Grid freezes after…");
  });

  it("does not cut a first line that fits", async () => {
    const draft = await draftFor("x".repeat(80));
    expect(draft.title).toBe("x".repeat(80));
  });
});

describe("FeedbackLauncher: sending from the keyboard", () => {
  it("sends with Ctrl+Enter and with Cmd+Enter, and a plain Enter only adds a line", async () => {
    const { user, onSubmit } = setup();
    await openPanel(user);
    const box = screen.getByLabelText("What happened?");
    await user.type(box, "Grid freezes");
    await user.keyboard("{Enter}");
    expect(box).toHaveValue("Grid freezes\n");
    expect(onSubmit).not.toHaveBeenCalled();

    await user.keyboard("{Control>}{Enter}{/Control}");
    await screen.findByText("Thank you, we got it");
    expect(onSubmit).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: "Send another" }));
    await user.type(screen.getByLabelText("What happened?"), "Again");
    await user.keyboard("{Meta>}{Enter}{/Meta}");
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2));
  });

  it("does nothing on Ctrl+Enter while there is no text", async () => {
    const { user, onSubmit } = setup();
    await openPanel(user);
    await user.type(screen.getByLabelText("What happened?"), "   ");
    await user.keyboard("{Control>}{Enter}{/Control}");
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.queryByText("Thank you, we got it")).not.toBeInTheDocument();
  });

  it("ignores the Enter that confirms an input-method composition", async () => {
    const { user, onSubmit } = setup();
    await openPanel(user);
    const box = screen.getByLabelText("What happened?");
    await user.type(box, "Grid freezes");
    fireEvent.keyDown(box, { key: "Enter", ctrlKey: true, isComposing: true });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("does not show the keyboard hint on a narrow screen", async () => {
    viewportWidth = 500;
    const { user } = setup();
    await openPanel(user);
    expect(screen.queryByText("Ctrl+Enter to send")).not.toBeInTheDocument();
  });
});

describe("FeedbackLauncher: suggestions", () => {
  const suggestions = [
    { label: "Something is broken", text: "Something is broken: " },
    { label: "I have an idea", text: "I have an idea: " },
  ];
  const group = () => screen.queryByRole("group", { name: "Ways to start" });

  it("shows none unless some are passed", async () => {
    const { user } = setup();
    await openPanel(user);
    expect(group()).not.toBeInTheDocument();
  });

  it("shows them while the text box is empty, and a press starts the text with focus after it", async () => {
    const { user } = setup({ suggestions });
    await openPanel(user);
    expect(
      within(group()!).getAllByRole("button").map((b) => b.textContent)
    ).toEqual(["Something is broken", "I have an idea"]);

    await user.click(screen.getByRole("button", { name: "I have an idea" }));
    const box = screen.getByLabelText("What happened?");
    expect(box).toHaveValue("I have an idea: ");
    expect(box).toHaveFocus();
    expect(box).toHaveProperty("selectionStart", "I have an idea: ".length);
    expect(group()).not.toBeInTheDocument();
  });

  it("goes once there is text, and comes back when the text is cleared", async () => {
    const { user } = setup({ suggestions });
    await openPanel(user);
    await user.type(screen.getByLabelText("What happened?"), "Grid");
    expect(group()).not.toBeInTheDocument();
    await user.clear(screen.getByLabelText("What happened?"));
    expect(group()).toBeInTheDocument();
  });

  it("sends what a suggestion started, with the title from it", async () => {
    const { user, onSubmit } = setup({ suggestions });
    await openPanel(user);
    await user.click(screen.getByRole("button", { name: "I have an idea" }));
    await user.type(screen.getByLabelText("What happened?"), "dark mode");
    await user.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByText("Thank you, we got it");
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      title: "I have an idea: dark mode",
      text: "I have an idea: dark mode",
    });
  });
});

describe("FeedbackLauncher: the visibility chip", () => {
  const options = [
    {
      value: "Private",
      label: "Only me",
      description: "Only you and admins can read it",
      icon: <svg data-testid="icon-private" />,
    },
    {
      value: "Public",
      label: "Everyone",
      description: "Colleagues can read it",
      icon: <svg data-testid="icon-public" />,
    },
  ];

  it("shows the chosen option's icon and label, and names itself for screen readers", async () => {
    const { user } = setup({
      visibilityOptions: options,
      defaultVisibility: "Private",
    });
    await openPanel(user);
    const chip = screen.getByRole("button", {
      name: "Who can see this? Only me",
    });
    expect(within(chip).getByTestId("icon-private")).toBeInTheDocument();
    expect(chip).toHaveTextContent("Only me");
  });

  it("lists every option with its description in a menu, and follows the choice", async () => {
    const { user } = setup({ visibilityOptions: options });
    await openPanel(user);
    await user.click(
      screen.getByRole("button", { name: "Who can see this? Only me" })
    );
    expect(
      screen.getByText("Only you and admins can read it")
    ).toBeInTheDocument();
    expect(screen.getByText("Colleagues can read it")).toBeInTheDocument();
    await user.click(screen.getByRole("menuitemradio", { name: /Everyone/ }));

    const chip = await screen.findByRole("button", {
      name: "Who can see this? Everyone",
    });
    expect(within(chip).getByTestId("icon-public")).toBeInTheDocument();
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("is disabled while sending", async () => {
    let finish: () => void = () => {};
    const onSubmit = jest.fn(
      () => new Promise<void>((resolve) => (finish = resolve))
    );
    const { user } = setup({ onSubmit, visibilityOptions: options });
    await openPanel(user);
    await fillIn(user);
    await user.click(screen.getByRole("button", { name: "Send" }));
    expect(
      await screen.findByRole("button", { name: "Who can see this? Only me" })
    ).toBeDisabled();
    await act(async () => finish());
  });
});

const FILE_TYPES = [".pdf", ".md", ".json", ".txt", ".log", ".csv"];
const FILE_TYPES_ACCEPT = ".pdf,.md,.json,.txt,.log,.csv";

/** A file that is not an image, of `size` bytes. A browser gives `.md` and `.log` no type at all, so `type` is empty. */
function doc(name: string, size = 100, type = ""): File {
  const file = new File(["x"], name, { type });
  Object.defineProperty(file, "size", { value: size });
  return file;
}

function attachInput() {
  const input = document.querySelector<HTMLInputElement>(
    "[data-slot='feedback-launcher-attach-input']"
  );
  if (!input) throw new Error("no attach input");
  return input;
}

async function attachByPicker(
  user: ReturnType<typeof userEvent.setup>,
  ...files: File[]
) {
  await user.upload(attachInput(), files);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function fileList() {
  return screen.queryByRole("list", { name: "Attached files" });
}

/** The name of each row in the list of attached files. */
function fileNames() {
  return within(fileList() ?? document.body)
    .queryAllByRole("listitem")
    .map((row) => row.querySelector("span")?.textContent);
}

function dropOnPanel(...files: File[]) {
  const dropzone = document.querySelector(
    "[data-slot='feedback-launcher-dropzone']"
  )!;
  fireEvent.drop(dropzone, { dataTransfer: { files, types: ["Files"] } });
}

describe("FeedbackLauncher: attaching files", () => {
  it("has no Attach a file button or input, and sends no files, when the app passes no file types", async () => {
    const { user, onSubmit } = setup();
    await openPanel(user);
    expect(
      screen.queryByRole("button", { name: "Attach a file" })
    ).not.toBeInTheDocument();
    expect(
      document.querySelector("[data-slot='feedback-launcher-attach-input']")
    ).toBeNull();
    await fillIn(user);
    await user.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByText("Thank you, we got it");
    expect(onSubmit.mock.calls[0][2]).toEqual([]);
  });

  it("puts the button right after Add image, and gives its input the types it was passed", async () => {
    const { user } = setup({ acceptedFileTypes: FILE_TYPES });
    await openPanel(user);
    const toolbar = screen.getByRole("toolbar", { name: "Attachments" });
    expect(
      within(toolbar)
        .getAllByRole("button")
        .map((button) => button.getAttribute("aria-label"))
    ).toEqual(["Add image", "Attach a file"]);
    expect(attachInput()).toHaveAttribute("accept", FILE_TYPES_ACCEPT);
    expect(attachInput()).toHaveAttribute("multiple");
    // The image picker keeps its own types.
    expect(fileInput()).toHaveAttribute("accept", "image/*");
  });

  it("opens the file picker from the button, by keyboard too", async () => {
    const { user } = setup({ acceptedFileTypes: FILE_TYPES });
    await openPanel(user);
    const click = jest.spyOn(attachInput(), "click");
    const button = screen.getByRole("button", { name: "Attach a file" });
    button.focus();
    await user.keyboard("{Enter}");
    expect(click).toHaveBeenCalledTimes(1);
    await user.keyboard(" ");
    expect(click).toHaveBeenCalledTimes(2);
  });

  it("does not count the button in maxVisibleTools, so a tool is not pushed into the menu", async () => {
    const tool = (id: string): FeedbackAttachmentTool => ({
      id,
      label: id,
      run: async () => null,
    });
    const { user } = setup({
      acceptedFileTypes: FILE_TYPES,
      attachmentTools: [tool("One"), tool("Two")],
      maxVisibleTools: 2,
    });
    await openPanel(user);
    const toolbar = screen.getByRole("toolbar", { name: "Attachments" });
    expect(
      within(toolbar)
        .getAllByRole("button")
        .map((button) => button.getAttribute("aria-label") ?? button.textContent)
    ).toEqual([
      "Add image",
      "Attach a file",
      "One",
      "More attachment tools",
    ]);
  });

  it("accepts a file by its extension, whatever type the browser gave it, and shows its name, size and count", async () => {
    const { user } = setup({ acceptedFileTypes: FILE_TYPES });
    await openPanel(user);
    await attachByPicker(
      user,
      doc("notes.md", 2048),
      doc("SERVER.LOG", 100, "application/octet-stream"),
      doc("sheet.csv", 100, "application/vnd.ms-excel")
    );
    expect(fileNames()).toEqual(["notes.md", "SERVER.LOG", "sheet.csv"]);
    expect(screen.getByText("2 KB")).toBeInTheDocument();
    expect(screen.getByText("3/10 files")).toBeInTheDocument();
    // They are files, not pictures: no thumbnail, and the image count is not touched.
    expect(thumbnails()).toHaveLength(0);
    expect(screen.queryByText(/images$/)).not.toBeInTheDocument();
  });

  it("hands the files to onSubmit beside the images, as the same objects", async () => {
    const { user, onSubmit } = setup({ acceptedFileTypes: FILE_TYPES });
    await openPanel(user);
    await fillIn(user);
    const shot = image("shot.png");
    const report = doc("report.pdf", 100, "application/pdf");
    const log = doc("run.log");
    await addByPicker(user, shot);
    await attachByPicker(user, report, log);
    await user.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByText("Thank you, we got it")).toBeVisible();
    expect(onSubmit).toHaveBeenCalledTimes(1);
    const [, images, files] = onSubmit.mock.calls[0];
    expect(images).toEqual([shot]);
    expect(files).toHaveLength(2);
    expect(files[0]).toBe(report);
    expect(files[1]).toBe(log);
  });

  it("sends the files only after the text, and Send does not need a file", async () => {
    const { user, onSubmit } = setup({ acceptedFileTypes: FILE_TYPES });
    await openPanel(user);
    await attachByPicker(user, doc("a.txt"));
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
    await fillIn(user);
    expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("removes a file before sending, and moves focus to the next row, then to the text box", async () => {
    const { user, onSubmit } = setup({ acceptedFileTypes: FILE_TYPES });
    await openPanel(user);
    await fillIn(user);
    await attachByPicker(user, doc("a.txt"), doc("b.txt"), doc("c.txt"));

    await user.click(screen.getByRole("button", { name: "Remove a.txt" }));
    expect(fileNames()).toEqual(["b.txt", "c.txt"]);
    expect(screen.getByRole("button", { name: "Remove b.txt" })).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Remove c.txt" }));
    expect(screen.getByRole("button", { name: "Remove b.txt" })).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Remove b.txt" }));
    expect(fileList()).not.toBeInTheDocument();
    expect(screen.getByLabelText("What happened?")).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByText("Thank you, we got it");
    expect(onSubmit.mock.calls[0][2]).toEqual([]);
  });

  it("takes the same file again after it was removed", async () => {
    const { user } = setup({ acceptedFileTypes: FILE_TYPES });
    await openPanel(user);
    const report = doc("report.pdf", 100, "application/pdf");
    await attachByPicker(user, report);
    await user.click(screen.getByRole("button", { name: "Remove report.pdf" }));
    expect(fileList()).not.toBeInTheDocument();
    await attachByPicker(user, report);
    expect(fileNames()).toEqual(["report.pdf"]);
  });

  it("turns away a wrong extension in words, with what is allowed, and keeps the good file", async () => {
    const { user } = setup({ acceptedFileTypes: FILE_TYPES });
    await openPanel(user);
    await attachByPicker(
      user,
      doc("setup.exe", 100, "application/x-msdownload"),
      doc("ok.txt")
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "setup.exe is not a file type that can be sent. Allowed: .pdf, .md, .json, .txt, .log, .csv."
    );
    expect(fileNames()).toEqual(["ok.txt"]);
  });

  it("names the file limit, not the image limit, for a file that is too big", async () => {
    const { user } = setup({
      acceptedFileTypes: FILE_TYPES,
      maxImageBytes: 1000,
    });
    await openPanel(user);
    await attachByPicker(
      user,
      doc("big.pdf", 11 * 1024 * 1024, "application/pdf"),
      doc("edge.pdf", 10 * 1024 * 1024, "application/pdf")
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "big.pdf is larger than 10 MB."
    );
    expect(fileNames()).toEqual(["edge.pdf"]);
  });

  it("uses the size limit that was passed, in the units that were passed", async () => {
    const { user } = setup({
      acceptedFileTypes: FILE_TYPES,
      maxFileBytes: 5 * 1024,
      labels: { sizeUnits: ["B", "KiB", "MiB", "GiB", "TiB"] },
    });
    await openPanel(user);
    await attachByPicker(user, doc("a.txt", 6 * 1024));
    expect(screen.getByRole("status")).toHaveTextContent(
      "a.txt is larger than 5 KiB."
    );
  });

  it("stops at the file limit, says so, and turns the button off at the limit", async () => {
    const { user } = setup({ acceptedFileTypes: FILE_TYPES, maxFiles: 2 });
    await openPanel(user);
    await attachByPicker(user, doc("a.txt"), doc("b.txt"), doc("c.txt"));
    expect(fileNames()).toEqual(["a.txt", "b.txt"]);
    expect(screen.getByRole("status")).toHaveTextContent(
      "You can add at most 2 files."
    );
    expect(screen.getByText("2/2 files")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Attach a file" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Remove a.txt" }));
    expect(screen.getByRole("button", { name: "Attach a file" })).toBeEnabled();
  });

  it("counts files apart from images: a full strip does not stop files, and full files do not stop images", async () => {
    const { user } = setup({
      acceptedFileTypes: FILE_TYPES,
      maxImages: 1,
      maxFiles: 1,
    });
    await openPanel(user);
    await addByPicker(user, image("a.png"));
    expect(screen.getByRole("button", { name: "Add image" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Attach a file" })).toBeEnabled();
    await attachByPicker(user, doc("a.txt"));
    expect(screen.getByRole("button", { name: "Attach a file" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Remove a.png" }));
    expect(screen.getByRole("button", { name: "Add image" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Attach a file" })).toBeDisabled();
  });

  it("sorts what is dropped: an image to the strip, a file to the list, the rest refused, all in one message list", async () => {
    const { user } = setup({ acceptedFileTypes: FILE_TYPES });
    await openPanel(user);
    dropOnPanel(
      image("dropped.png"),
      doc("report.pdf", 100, "application/pdf"),
      doc("setup.exe", 100, "application/x-msdownload"),
      doc("big.csv", 11 * 1024 * 1024)
    );
    await waitFor(() => expect(thumbnails()).toHaveLength(1));
    expect(thumbnails()[0]).toHaveAttribute("alt", "dropped.png");
    expect(fileNames()).toEqual(["report.pdf"]);
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("setup.exe is not a file type");
    expect(status).toHaveTextContent("big.csv is larger than 10 MB.");
  });

  it("keeps the tools on the image strip: a file a tool returns is refused as not an image, also with files on", async () => {
    const tool: FeedbackAttachmentTool = {
      id: "snip",
      label: "Tool snip",
      run: async () => [doc("report.pdf", 100, "application/pdf")],
    };
    const { user } = setup({
      acceptedFileTypes: FILE_TYPES,
      attachmentTools: [tool],
    });
    await openPanel(user);
    await user.click(screen.getByRole("button", { name: "Tool snip" }));
    expect(
      await screen.findByText("report.pdf is not an image type that can be sent.")
    ).toBeInTheDocument();
    expect(fileList()).not.toBeInTheDocument();
    expect(thumbnails()).toHaveLength(0);
  });

  it("sorts a picked file the same way: a picture picked with Attach a file lands in the strip", async () => {
    const { user } = setup({ acceptedFileTypes: FILE_TYPES });
    await openPanel(user);
    await attachByPicker(user, image("shot.png"), doc("run.log"));
    expect(thumbnails().map((img) => img.getAttribute("alt"))).toEqual([
      "shot.png",
    ]);
    expect(fileNames()).toEqual(["run.log"]);
  });

  it("adds a pasted file, and leaves a paste that carries text alone", async () => {
    const { user } = setup({ acceptedFileTypes: FILE_TYPES });
    await openPanel(user);
    const textarea = screen.getByLabelText("What happened?");
    fireEvent.paste(textarea, {
      clipboardData: { files: [doc("pasted.json")], types: ["Files"] },
    });
    expect(fileNames()).toEqual(["pasted.json"]);
    const textPaste = fireEvent.paste(textarea, {
      clipboardData: {
        files: [doc("other.json")],
        types: ["text/plain", "Files"],
      },
    });
    expect(textPaste).toBe(true);
    expect(fileNames()).toEqual(["pasted.json"]);
  });

  it("still refuses a dropped PDF as a wrong image type when files are off", async () => {
    const { user } = setup();
    await openPanel(user);
    dropOnPanel(doc("report.pdf", 100, "application/pdf"));
    expect(
      await screen.findByText("report.pdf is not an image type that can be sent.")
    ).toBeInTheDocument();
    expect(fileList()).not.toBeInTheDocument();
  });

  it("keeps the files when the panel is closed and opened again", async () => {
    const { user } = setup({ acceptedFileTypes: FILE_TYPES });
    await openPanel(user);
    await attachByPicker(user, doc("a.txt"));
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );
    await openPanel(user);
    expect(fileNames()).toEqual(["a.txt"]);
  });

  it("turns the button and the remove buttons off while sending", async () => {
    let finish: () => void = () => {};
    const onSubmit = jest.fn(
      () => new Promise<void>((resolve) => (finish = resolve))
    );
    const { user } = setup({ acceptedFileTypes: FILE_TYPES, onSubmit });
    await openPanel(user);
    await fillIn(user);
    await attachByPicker(user, doc("a.txt"));
    await user.click(screen.getByRole("button", { name: "Send" }));
    expect(screen.getByRole("button", { name: "Attach a file" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Remove a.txt" })).toBeDisabled();
    await act(async () => finish());
    await screen.findByText("Thank you, we got it");
  });

  it("starts the next draft with no files after a finished send", async () => {
    const { user } = setup({ acceptedFileTypes: FILE_TYPES });
    await openPanel(user);
    await fillIn(user);
    await attachByPicker(user, doc("a.txt"));
    await user.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByText("Thank you, we got it");
    await user.click(screen.getByRole("button", { name: "Send another" }));
    expect(fileList()).not.toBeInTheDocument();
  });

  it("uses the labels that are passed for everything it adds", async () => {
    const { user } = setup({
      acceptedFileTypes: FILE_TYPES,
      maxFiles: 1,
      labels: {
        attachFile: "Dosya ekle",
        filesList: "Eklenen dosyalar",
        fileCount: "{0}/{1} dosya",
        removeFile: "{0} dosyasını kaldır",
        rejectedFileType: "{0} gönderilemez. İzin verilenler: {1}",
        tooManyFiles: "En fazla {0} dosya eklenebilir.",
        rejectedFileSize: "{0}, {1} sınırını aşıyor.",
      },
    });
    await openPanel(user);
    expect(screen.queryByRole("button", { name: "Attach a file" })).toBeNull();
    await attachByPicker(user, doc("a.txt"), doc("b.txt"), doc("c.exe"));
    expect(
      screen.getByRole("list", { name: "Eklenen dosyalar" })
    ).toBeInTheDocument();
    expect(screen.getByText("1/1 dosya")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "a.txt dosyasını kaldır" })
    ).toBeInTheDocument();
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("En fazla 1 dosya eklenebilir.");
    expect(status).toHaveTextContent(
      "c.exe gönderilemez. İzin verilenler: .pdf, .md, .json, .txt, .log, .csv"
    );
  });
});

describe("FeedbackLauncher: files that fail to upload", () => {
  async function sendWith(
    props: Partial<FeedbackLauncherProps>,
    failed: (all: { image: File; pdf: File; log: File }) => File[]
  ) {
    const all = {
      image: image("shot.png"),
      pdf: doc("report.pdf", 100, "application/pdf"),
      log: doc("run.log"),
    };
    const onSubmit = jest
      .fn()
      .mockResolvedValue({ ref: { itemId: 9 }, failed: failed(all) });
    const view = setup({
      onSubmit,
      acceptedFileTypes: FILE_TYPES,
      ...props,
    });
    await openPanel(view.user);
    await fillIn(view.user);
    await addByPicker(view.user, all.image);
    await attachByPicker(view.user, all.pdf, all.log);
    await view.user.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByText(
      "Your feedback was saved, but some images or files could not be uploaded."
    );
    return { ...view, ...all, onSubmit };
  }

  it("says the item saved and shows a failed file as a row with its name, not as a broken picture", async () => {
    await sendWith({ onRetry: jest.fn() }, ({ pdf }) => [pdf]);
    expect(fileNames()).toEqual(["report.pdf"]);
    expect(strip()).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
    // The row is the end of the road for that file: it has no remove button.
    expect(
      screen.queryByRole("button", { name: "Remove report.pdf" })
    ).not.toBeInTheDocument();
  });

  it("shows both lists when an image and a file failed", async () => {
    await sendWith({ onRetry: jest.fn() }, ({ image: shot, log }) => [
      shot,
      log,
    ]);
    await waitFor(() =>
      expect(thumbnails().map((img) => img.getAttribute("alt"))).toEqual([
        "shot.png",
      ])
    );
    expect(fileNames()).toEqual(["run.log"]);
  });

  it("retries only the files through onRetry, with the saved ref, and never saves the item again", async () => {
    const onRetry = jest.fn().mockResolvedValue(undefined);
    const { user, onSubmit, pdf } = await sendWith({ onRetry }, ({ pdf }) => [
      pdf,
    ]);
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Thank you, we got it")).toBeVisible();
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onRetry.mock.calls[0][0]).toEqual({ itemId: 9 });
    expect(onRetry.mock.calls[0][1]).toEqual([]);
    expect(onRetry.mock.calls[0][2]).toHaveLength(1);
    expect(onRetry.mock.calls[0][2][0]).toBe(pdf);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("retries the failed image and the failed file together, each in its own argument", async () => {
    const onRetry = jest.fn().mockResolvedValue(undefined);
    const { user, onSubmit, image: shot, log } = await sendWith(
      { onRetry },
      ({ image: i, log: l }) => [i, l]
    );
    await user.click(screen.getByRole("button", { name: "Retry" }));
    await screen.findByText("Thank you, we got it");
    expect(onRetry).toHaveBeenCalledWith({ itemId: 9 }, [shot], [log]);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("keeps what still fails, says why in words for files, and retries again without a second item", async () => {
    const onRetry = jest.fn();
    const { user, onSubmit, pdf, log } = await sendWith({ onRetry }, ({ pdf, log }) => [
      pdf,
      log,
    ]);
    onRetry.mockResolvedValueOnce({ failed: [log] });
    onRetry.mockResolvedValueOnce({});

    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The images or files could not be uploaded. Try again."
    );
    expect(fileNames()).toEqual(["run.log"]);

    await user.click(screen.getByRole("button", { name: "Retry" }));
    await screen.findByText("Thank you, we got it");
    expect(onRetry).toHaveBeenNthCalledWith(1, { itemId: 9 }, [], [pdf, log]);
    expect(onRetry).toHaveBeenNthCalledWith(2, { itemId: 9 }, [], [log]);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("falls back to the files text when a retry that carried a file rejects without a message", async () => {
    const onRetry = jest.fn().mockRejectedValue(new Error());
    const { user, onSubmit } = await sendWith({ onRetry }, ({ pdf }) => [pdf]);
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The images or files could not be uploaded. Try again."
    );
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("takes a failed file for an image only when it is not one it was given, as it always did", async () => {
    // An app that never heard of files returns the images it was given: nothing changes for it.
    const onSubmit = jest.fn();
    const shot = image("shot.png");
    onSubmit.mockResolvedValue({ ref: 1, failed: [shot] });
    const onRetry = jest.fn().mockResolvedValue(undefined);
    const { user } = setup({ onSubmit, onRetry });
    await openPanel(user);
    await fillIn(user);
    await addByPicker(user, shot);
    await user.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByText(
      "Your feedback was saved, but some images could not be uploaded."
    );
    await user.click(screen.getByRole("button", { name: "Retry" }));
    await screen.findByText("Thank you, we got it");
    expect(onRetry).toHaveBeenCalledWith(1, [shot], []);
  });

  it("shows a File listed twice in `failed` once, and gives it to onRetry once", async () => {
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    try {
      const onRetry = jest.fn().mockResolvedValue(undefined);
      const { user, image: shot, pdf } = await sendWith(
        { onRetry },
        ({ image: i, pdf: p }) => [p, p, i, i]
      );
      await waitFor(() =>
        expect(thumbnails().map((img) => img.getAttribute("alt"))).toEqual([
          "shot.png",
        ])
      );
      expect(fileNames()).toEqual(["report.pdf"]);
      const duplicateKeys = consoleError.mock.calls.filter((args) =>
        args.some((arg) => String(arg).includes("same key"))
      );
      expect(duplicateKeys).toEqual([]);

      await user.click(screen.getByRole("button", { name: "Retry" }));
      await screen.findByText("Thank you, we got it");
      expect(onRetry).toHaveBeenCalledTimes(1);
      expect(onRetry).toHaveBeenCalledWith({ itemId: 9 }, [shot], [pdf]);
    } finally {
      consoleError.mockRestore();
    }
  });

  it("drops the failed files with Done and starts a clean draft", async () => {
    const { user } = await sendWith({ onRetry: jest.fn() }, ({ pdf }) => [pdf]);
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(fileList()).not.toBeInTheDocument();
    expect(screen.getByLabelText("What happened?")).toHaveValue("");
  });
});

describe("FeedbackLauncher: images and files that were refused", () => {
  const REFUSED = "Refused, so trying again will not help.";

  /** What the refused lists hold, in order: an image by its alt text, a file by its name. */
  function refusedNames(text = REFUSED) {
    return screen
      .queryAllByRole("list", { name: (name) => name.startsWith(text) })
      .flatMap((list) => within(list).queryAllByRole("listitem"))
      .map(
        (row) =>
          row.querySelector("img")?.getAttribute("alt") ??
          row.querySelector("span")?.textContent
      );
  }

  async function sendWith(
    props: Partial<FeedbackLauncherProps>,
    failed: (all: {
      image: File;
      pdf: File;
      log: File;
    }) => FeedbackSubmitResult["failed"]
  ) {
    const all = {
      image: image("shot.png"),
      pdf: doc("report.pdf", 100, "application/pdf"),
      log: doc("run.log"),
    };
    const onSubmit = jest
      .fn()
      .mockResolvedValue({ ref: { itemId: 9 }, failed: failed(all) });
    const view = setup({
      onSubmit,
      acceptedFileTypes: FILE_TYPES,
      ...props,
    });
    await openPanel(view.user);
    await fillIn(view.user);
    await addByPicker(view.user, all.image);
    await attachByPicker(view.user, all.pdf, all.log);
    await view.user.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByText(
      "Your feedback was saved, but some images or files could not be uploaded."
    );
    return { ...view, ...all, onSubmit };
  }

  it("shows the refused apart with their own text, and retries only the failed ones", async () => {
    const onRetry = jest.fn().mockResolvedValue(undefined);
    const { user, onSubmit, image: shot, log } = await sendWith(
      { onRetry },
      ({ image: i, pdf, log: l }) => [
        { file: i, reason: "failed" },
        { file: pdf, reason: "refused" },
        l,
      ]
    );
    await waitFor(() =>
      expect(thumbnails().map((img) => img.getAttribute("alt"))).toEqual([
        "shot.png",
      ])
    );
    expect(fileNames()).toEqual(["run.log"]);
    expect(screen.getByText(REFUSED)).toBeInTheDocument();
    expect(refusedNames()).toEqual(["report.pdf"]);
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Retry" }));
    // The refused file is not given again, and the item is not saved again.
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onRetry).toHaveBeenCalledWith({ itemId: 9 }, [shot], [log]);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    // What was refused stays on screen, with no Retry for it and no "try again".
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Retry" })
      ).not.toBeInTheDocument()
    );
    expect(screen.queryByText("Thank you, we got it")).not.toBeInTheDocument();
    expect(strip()).not.toBeInTheDocument();
    expect(fileList()).not.toBeInTheDocument();
    expect(refusedNames()).toEqual(["report.pdf"]);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    // The Retry button had focus and is gone: the text that says why takes it.
    expect(screen.getByText(REFUSED)).toHaveFocus();
    expect(screen.getByRole("button", { name: "Done" })).toBeEnabled();
  });

  it("has no Retry when everything that did not upload was refused, and Done starts a clean draft", async () => {
    const onRetry = jest.fn();
    const { user } = await sendWith({ onRetry }, ({ image: i, pdf }) => [
      { file: i, reason: "refused" },
      { file: pdf, reason: "refused" },
    ]);
    await waitFor(() =>
      expect(refusedNames()).toEqual(["shot.png", "report.pdf"])
    );
    expect(screen.getByText(REFUSED)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Retry" })
    ).not.toBeInTheDocument();
    expect(strip()).not.toBeInTheDocument();
    expect(fileList()).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(onRetry).not.toHaveBeenCalled();
    expect(screen.getByLabelText("What happened?")).toHaveValue("");
  });

  it("reads why there is no Retry on arrival, and names the two refused lists apart", async () => {
    await sendWith({ onRetry: jest.fn() }, ({ image: i, pdf }) => [
      { file: i, reason: "refused" },
      { file: pdf, reason: "refused" },
    ]);
    // The heading has focus when the view opens, and the refused text is its description, so it is read with it.
    const heading = screen.getByText(
      "Your feedback was saved, but some images or files could not be uploaded."
    );
    await waitFor(() => expect(heading).toHaveFocus());
    expect(heading).toHaveAccessibleDescription(REFUSED);
    // Each list has a name of its own, the refused text and then the name its failed counterpart has.
    const images = screen.getByRole("list", { name: `${REFUSED} Attachments` });
    const files = screen.getByRole("list", {
      name: `${REFUSED} Attached files`,
    });
    await waitFor(() =>
      expect(within(images).getByRole("img")).toHaveAttribute("alt", "shot.png")
    );
    expect(within(files).getByText("report.pdf")).toBeInTheDocument();
  });

  it("gives the heading no description when nothing was refused", async () => {
    await sendWith({ onRetry: jest.fn() }, ({ pdf }) => [pdf]);
    const heading = screen.getByText(
      "Your feedback was saved, but some images or files could not be uploaded."
    );
    expect(heading).not.toHaveAttribute("aria-describedby");
  });

  it("still retries a plain File, and keeps one that a retry refuses out of the next retry", async () => {
    const onRetry = jest.fn();
    const { user, onSubmit, pdf, log } = await sendWith(
      { onRetry },
      ({ pdf: p, log: l }) => [p, l]
    );
    expect(screen.queryByText(REFUSED)).not.toBeInTheDocument();
    onRetry.mockResolvedValueOnce({
      failed: [{ file: log, reason: "refused" }, pdf],
    });
    onRetry.mockResolvedValueOnce({});

    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The images or files could not be uploaded. Try again."
    );
    expect(fileNames()).toEqual(["report.pdf"]);
    expect(refusedNames()).toEqual(["run.log"]);

    await user.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Retry" })
      ).not.toBeInTheDocument()
    );
    expect(onRetry).toHaveBeenNthCalledWith(1, { itemId: 9 }, [], [pdf, log]);
    expect(onRetry).toHaveBeenNthCalledWith(2, { itemId: 9 }, [], [pdf]);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(fileList()).not.toBeInTheDocument();
    expect(refusedNames()).toEqual(["run.log"]);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("uses the refused text that is passed, also where an app sends only images", async () => {
    const shot = image("shot.png");
    const onSubmit = jest
      .fn()
      .mockResolvedValue({ ref: 1, failed: [{ file: shot, reason: "refused" }] });
    const custom = "Reddedildi; yeniden denemek işe yaramaz.";
    const { user } = setup({
      onSubmit,
      onRetry: jest.fn(),
      labels: { refused: custom },
    });
    await openPanel(user);
    await fillIn(user);
    await addByPicker(user, shot);
    await user.click(screen.getByRole("button", { name: "Send" }));
    // Only an image did not upload, so the heading keeps the image text.
    await screen.findByText(
      "Your feedback was saved, but some images could not be uploaded."
    );
    expect(screen.getByText(custom)).toBeInTheDocument();
    expect(screen.queryByText(REFUSED)).not.toBeInTheDocument();
    await waitFor(() => expect(refusedNames(custom)).toEqual(["shot.png"]));
    expect(
      screen.queryByRole("button", { name: "Retry" })
    ).not.toBeInTheDocument();
  });
});

describe("FeedbackLauncher: colours", () => {
  it("shows nothing under the thank-you text by default", async () => {
    const { user } = setup();
    await openPanel(user);
    await fillIn(user);
    await user.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByText("Thank you, we got it");
    expect(
      document.querySelector("[data-slot='feedback-launcher-sent-extra']")
    ).toBeNull();
  });

  it("renders the sent extra only once the item is sent, and its close shuts the panel", async () => {
    const renderSentExtra = jest.fn(({ close }: { close: () => void }) => (
      <a href="/feedback" onClick={close}>
        See my feedback
      </a>
    ));
    const { user } = setup({ renderSentExtra });
    await openPanel(user);
    await fillIn(user);
    // Not while the person is still writing.
    expect(screen.queryByText("See my feedback")).not.toBeInTheDocument();
    expect(renderSentExtra).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Send" }));
    const link = await screen.findByRole("link", { name: "See my feedback" });
    expect(link).toBeVisible();
    expect(link).toHaveAttribute("href", "/feedback");

    await user.click(link);
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );
  });

  it("uses theme tokens only, so light and dark both work", () => {
    const source = fs.readFileSync(
      path.join(__dirname, "../custom/feedback-launcher.tsx"),
      "utf8"
    );
    expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(source).not.toMatch(/\brgba?\(/);
    expect(source).not.toMatch(
      /\b(?:bg|text|border|ring|fill|stroke)-(?:white|black|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone)(?:-\d+)?\b/
    );
  });
});
