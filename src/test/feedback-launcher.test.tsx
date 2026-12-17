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
  type FeedbackLauncherProps,
} from "../custom/feedback-launcher";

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
  title = "Grid freezes",
  text = "It froze when I sorted."
) {
  await user.type(screen.getByLabelText("Title"), title);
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

  it("puts focus on the title field when it opens", async () => {
    const { user } = setup();
    await openPanel(user);
    expect(screen.getByLabelText("Title")).toHaveFocus();
  });

  it("is a bottom sheet on a narrow screen", async () => {
    viewportWidth = 500;
    const { user } = setup();
    const dialog = await openPanel(user);
    expect(dialog).toHaveAttribute("data-side", "bottom");
    expect(dialog).toHaveAttribute("data-slot", "sheet-content");
    expect(dialog).toHaveAccessibleName("Send feedback");
    expect(screen.getByLabelText("Title")).toBeInTheDocument();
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
    expect(screen.getByLabelText("Title")).toHaveValue("Grid freezes");
    expect(screen.getByLabelText("What happened?")).toHaveValue(
      "It froze when I sorted."
    );
    expect(thumbnails()).toHaveLength(1);
  });

  it("clears the draft on Cancel and closes", async () => {
    const { user } = setup();
    await openPanel(user);
    await fillIn(user);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );
    await openPanel(user);
    expect(screen.getByLabelText("Title")).toHaveValue("");
  });

  it("shows the page line only when a context is passed", async () => {
    const first = setup({ context: "/en/crew" });
    await openPanel(first.user);
    expect(screen.getByText("/en/crew", { exact: false })).toBeInTheDocument();
    expect(screen.getByText("Page:")).toBeInTheDocument();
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
  it("cannot send until the title and the text are filled in", async () => {
    const { user } = setup();
    await openPanel(user);
    const send = screen.getByRole("button", { name: "Send" });
    expect(send).toBeDisabled();
    await user.type(screen.getByLabelText("Title"), "Grid freezes");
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
    await fillIn(user, "  Grid freezes ", " It froze. ");
    const shot = image("shot.png");
    await addByPicker(user, shot);
    await user.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByText("Thank you, we got it")).toBeVisible();
    expect(screen.getByText("Sent: Grid freezes")).toBeInTheDocument();
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith(
      { title: "Grid freezes", text: "It froze.", visibility: "Private" },
      [shot]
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
    expect(screen.getByRole("radio", { name: "Only me and admins" })).toBeChecked();
    await user.click(screen.getByRole("radio", { name: /Everyone in my firm/ }));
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
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
  });

  it("starts a fresh draft on Send another", async () => {
    const { user } = setup();
    await openPanel(user);
    await fillIn(user);
    await addByPicker(user, image("shot.png"));
    await user.click(screen.getByRole("button", { name: "Send" }));
    await user.click(await screen.findByRole("button", { name: "Send another" }));
    expect(screen.getByLabelText("Title")).toHaveValue("");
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
    expect(screen.getByLabelText("Title")).toHaveValue("");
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
    expect(screen.getByLabelText("Title")).toBeDisabled();
    fireEvent.submit(screen.getByLabelText("Title").closest("form")!);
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
    expect(screen.getByLabelText("Title")).toHaveValue("Grid freezes");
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
    expect(onRetry).toHaveBeenCalledWith({ itemId: 7 }, [files[1]]);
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
    expect(onRetry).toHaveBeenLastCalledWith({ itemId: 7 }, [files[1]]);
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
    expect(screen.getByLabelText("Title")).toHaveValue("");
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
    expect(screen.getByText("0/5 images")).toBeInTheDocument();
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
    expect(within(dialog).getByLabelText("Title")).toHaveValue("Grid freezes");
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
    expect(screen.getByLabelText("Title")).toHaveValue("Grid freezes");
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
    const { user } = setup({ context: "/en/crew" });
    await openPanel(user);
    for (const name of ["Title", "What happened?"]) {
      expect(screen.getByLabelText(name)).toBeInTheDocument();
    }
    for (const name of ["Add image", "Cancel", "Send", "Close"]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
    expect(screen.getByText("0/5 images")).toBeInTheDocument();
  });

  it("uses the labels that are passed, and no English where one was replaced", async () => {
    const { user } = setup({
      context: "/tr/ekip",
      labels: {
        open: "Geri bildirim gönder",
        title: "Geri bildirim",
        titleField: "Başlık",
        textField: "Ne oldu?",
        addImage: "Görsel ekle",
        imageCount: "{0}/{1} görsel",
        cancel: "Vazgeç",
        send: "Gönder",
        page: "Sayfa:",
        close: "Kapat",
        attachments: "Ekler",
      },
    });
    await user.click(
      screen.getByRole("button", { name: "Geri bildirim gönder" })
    );
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveAccessibleName("Geri bildirim");
    expect(screen.getByLabelText("Başlık")).toBeInTheDocument();
    expect(screen.getByLabelText("Ne oldu?")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Görsel ekle" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Vazgeç" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Gönder" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Kapat" })).toBeInTheDocument();
    expect(screen.getByText("0/5 görsel")).toBeInTheDocument();
    expect(screen.getByText("Sayfa:")).toBeInTheDocument();
    for (const english of ["Title", "Cancel", "Add image", "Send"]) {
      expect(screen.queryByText(english)).not.toBeInTheDocument();
    }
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

describe("FeedbackLauncher: colours", () => {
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
