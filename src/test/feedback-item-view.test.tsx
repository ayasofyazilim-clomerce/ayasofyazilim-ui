import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "@ayasofyazilim-clomerce/ui/components/sonner";
import {
  FeedbackItemView,
  type FeedbackItemViewProps,
} from "@ayasofyazilim-clomerce/ui/custom/feedback-item-view";
import {
  feedbackItemActions,
  type FeedbackItemActions,
} from "@ayasofyazilim-clomerce/ui/lib/feedback-access";
import {
  readFeedbackNotes,
  type FeedbackItemDetail,
} from "@ayasofyazilim-clomerce/ui/lib/feedback-item";
import {
  isSpinning,
  NO_ANSWER,
  pendingCallback,
  settled,
} from "./helpers/feedback-answers";

// Many clicks through dialogs: slow on a busy machine.
jest.setTimeout(30_000);

jest.mock("@ayasofyazilim-clomerce/ui/components/sonner", () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}));

const ALEX = "aaaaaaaa-0000-4000-8000-000000000001";
const SAM = "aaaaaaaa-0000-4000-8000-000000000002";

const ITEM: FeedbackItemDetail = {
  id: "item",
  title: "The report opens on the wrong month",
  text: "I expected this month.",
  status: "New",
  visibility: "Public",
  creatorUserRef: SAM,
  creatorDisplayName: "Sam",
  creationTime: "2026-03-05T14:00:00Z",
  tenantName: "North office",
  url: "/en/invoices",
  issueLink: "https://issues.example/issues/7",
  imageCount: 2,
  images: [{ id: "p1" }, { id: "p2" }],
  attachments: [{ id: "f1", mimeType: "text/plain", sizeBytes: 3 }],
  replies: [
    {
      id: "r1",
      text: "We will look at it.",
      authorUserRef: ALEX,
      authorDisplayName: "Alex",
      time: "2026-03-05T15:00:00Z",
    },
  ],
};

const EVERY_ACTION: FeedbackItemActions = {
  setStatus: true,
  reply: true,
  setIssueLink: true,
  deleteItem: true,
  deleteImage: true,
  viewImages: true,
  downloadFile: true,
  readFile: true,
  deleteFile: true,
  isAuthor: false,
};

function show(props: Partial<FeedbackItemViewProps> = {}) {
  const ok = () => jest.fn(async () => ({ ok: true as const }));
  const callbacks = {
    onReply: ok(),
    onSetStatus: ok(),
    onSetIssueLink: ok(),
    onRemoveImage: ok(),
    onRemoveFile: ok(),
    onReadFile: jest.fn(async () => ({ ok: true as const, text: "x" })),
    onDelete: ok(),
    onDeleted: jest.fn(),
  };
  const view = (more?: Partial<FeedbackItemViewProps>) => (
    <FeedbackItemView
      item={ITEM}
      actions={EVERY_ACTION}
      currentUserRef={ALEX}
      locale="en"
      formatTime={(iso) => `at ${iso}`}
      imageHref={(id) => `/images/${id}`}
      fileHref={(id) => `/files/${id}`}
      {...callbacks}
      {...props}
      {...more}
    />
  );
  const { rerender, unmount } = render(view());
  return {
    ...callbacks,
    user: userEvent.setup(),
    leave: unmount,
    update: (more: Partial<FeedbackItemViewProps>) => rerender(view(more)),
  };
}

const button = (name: RegExp | string) => screen.getByRole("button", { name });
const sendReply = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.type(screen.getByRole("textbox"), "Hi");
  await user.click(button("Send reply"));
};
const noButton = (name: RegExp | string) =>
  expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();

describe("what an item shows", () => {
  it("has its header, its files and its conversation", () => {
    show({ moduleLabel: "Reports", showOrganisation: true });
    expect(
      screen.getByRole("heading", { name: ITEM.title! })
    ).toBeInTheDocument();
    expect(screen.getByText("Public")).toBeInTheDocument();
    expect(screen.getByText("Reports")).toBeInTheDocument();
    expect(screen.getByText("North office")).toBeInTheDocument();
    expect(screen.getByText("Files (1)")).toBeInTheDocument();
    expect(screen.getByText("I expected this month.")).toBeInTheDocument();
    expect(screen.getByText("Sam")).toBeInTheDocument();
    expect(screen.getByText("You")).toBeInTheDocument();
    expect(screen.getByText("at 2026-03-05T15:00:00Z")).toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: "Picture 2 of 2. Opens the picture in a new tab",
      })
    ).toHaveAttribute("href", "/images/p2");
  });

  it("names the organisation only when it is asked to", () => {
    show();
    expect(screen.queryByText("North office")).not.toBeInTheDocument();
  });

  it("links the page it was sent from only to the address the app gives", () => {
    const { update } = show();
    expect(screen.getByText("/en/invoices").closest("a")).toBeNull();
    update({ sentFromHref: "/en/invoices?tab=1" });
    expect(screen.getByRole("link", { name: "/en/invoices" })).toHaveAttribute(
      "href",
      "/en/invoices?tab=1"
    );
  });

  it("links a safe issue address by its host, and shows any other as text", () => {
    const { update } = show();
    const link = screen.getByRole("link", { name: /^Issue: / });
    expect(link).toHaveAttribute("href", ITEM.issueLink);
    expect(link).toHaveTextContent("Issue · issues.example");
    // Without the "//" a browser opens a page of the app.
    for (const issueLink of ["javascript:alert(1)", "https:/api/x"]) {
      update({ item: { ...ITEM, issueLink } });
      expect(screen.getByText(issueLink).closest("a")).toBeNull();
    }
  });

  it("shows the issue address that opens", () => {
    show({
      item: { ...ITEM, issueLink: "https://issues.example\\@other.example/7" },
    });
    const link = screen.getByRole("link", { name: /^Issue: / });
    const opens = "https://issues.example/@other.example/7";
    expect(link).toHaveAttribute("href", opens);
    expect(link).toHaveAttribute("title", opens);
    expect(link).toHaveAccessibleName(
      `Issue: ${opens} (Open the issue in a new tab)`
    );
  });

  it("shows markup as text", () => {
    const title = "<img src=x onerror=alert(1)>";
    show({ item: { ...ITEM, title, text: title } });
    expect(screen.getAllByText(title)).toHaveLength(2);
  });

  it("says how many pictures a user may not see, and does not offer to remove one", () => {
    show({ actions: { ...EVERY_ACTION, viewImages: false } });
    expect(
      screen.getByText(
        "Pictures sent with the message: 2. You may not view them."
      )
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^Picture/ })).toBeNull();
    noButton(/^Remove this picture/);
  });

  it("shows the raw name of a status it does not know, in gray", () => {
    show({
      item: { ...ITEM, status: "OnHold" },
      actions: { ...EVERY_ACTION, setStatus: false },
    });
    const badge = screen.getByTestId("feedback-item-status");
    expect(badge).toHaveTextContent("OnHold");
    expect(badge).toHaveClass("bg-muted");
  });

  it("shows a raw status and visibility that are names of every object", () => {
    show({
      item: { ...ITEM, status: "constructor", visibility: "toString" },
      actions: { ...EVERY_ACTION, setStatus: false },
    });
    expect(screen.getByTestId("feedback-item-status")).toHaveTextContent(
      "constructor"
    );
    expect(screen.getByText("toString")).toBeInTheDocument();
  });

  it("takes labels, in part and as undefined", () => {
    show({
      labels: {
        you: "Siz",
        statuses: { New: "Yeni" },
        menu: { label: undefined },
        files: { heading: "Dosyalar ({0})" },
        reply: { send: "Yanıtla" },
      },
    });
    expect(screen.getByText("Siz")).toBeInTheDocument();
    expect(screen.getByRole("combobox")).toHaveTextContent("Yeni");
    expect(screen.getByText("Dosyalar (1)")).toBeInTheDocument();
    expect(button("Yanıtla")).toBeInTheDocument();
    expect(button("More actions")).toBeInTheDocument();
  });
});

describe("the actions of an item", () => {
  const ACTIONS = () => [
    screen.queryByRole("combobox", { name: "Status" }),
    screen.queryByRole("button", { name: "Change the issue link" }),
    screen.queryByRole("button", { name: "More actions" }),
    screen.queryByRole("button", { name: "Remove this picture: Picture 1 of 2" }),
    screen.queryByRole("button", { name: /^Read file/ }),
    screen.queryByRole("button", { name: /^Remove file/ }),
    screen.queryByRole("textbox", { name: "Reply to the sender" }),
  ];

  it("show when they are allowed and have a callback", () => {
    show();
    expect(ACTIONS()).not.toContain(null);
  });

  it("are hidden when they are not allowed", () => {
    show({ actions: feedbackItemActions({ canViewImages: true }, false) });
    expect(ACTIONS().every((action) => action === null)).toBe(true);
    expect(screen.getByTestId("feedback-item-status")).toHaveTextContent("New");
  });

  it("are hidden without a callback", () => {
    show({
      onReply: undefined,
      onSetStatus: undefined,
      onSetIssueLink: undefined,
      onRemoveImage: undefined,
      onRemoveFile: undefined,
      onReadFile: undefined,
      onDelete: undefined,
    });
    expect(ACTIONS().every((action) => action === null)).toBe(true);
  });

  it("send a reply", async () => {
    const { onReply, user } = show();
    await sendReply(user);
    expect(onReply).toHaveBeenCalledWith("Hi");
  });

  it("read a file and remove it", async () => {
    const { onReadFile, onRemoveFile, user } = show();
    await user.click(button(/^Read file/));
    expect(onReadFile).toHaveBeenCalledWith("f1");
    await user.click(button(/^Remove file/));
    await user.click(button("Remove"));
    expect(onRemoveFile).toHaveBeenCalledWith("f1");
  });

  it("remove the picture that was chosen", async () => {
    const { onRemoveImage, user } = show();
    await user.click(button("Remove this picture: Picture 2 of 2"));
    expect(
      screen.getByRole("alertdialog", { name: "Remove this picture?" })
    ).toBeInTheDocument();
    await user.click(button("Remove"));
    expect(onRemoveImage).toHaveBeenCalledWith("p2");
    expect(toast.success).toHaveBeenCalledWith("Picture removed.");
  });

  it("change the issue link and the status", async () => {
    const { onSetIssueLink, onSetStatus, user } = show();
    await user.click(button("Change the issue link"));
    await user.click(button("Remove link"));
    expect(onSetIssueLink).toHaveBeenCalledWith(null);
    await settled();
    // Radix chooses by a typed letter, with the list closed.
    act(() => screen.getByRole("combobox").focus());
    await user.keyboard("d");
    expect(onSetStatus).toHaveBeenCalledWith("Done");
  });

  it("show a saved status until the item is loaded again", async () => {
    const { user, update } = show();
    act(() => screen.getByRole("combobox").focus());
    await user.keyboard("d");
    update({ moduleLabel: "Reports" });
    expect(screen.getByRole("combobox")).toHaveTextContent("Done");
    // Someone has set it back.
    update({ item: { ...ITEM } });
    expect(screen.getByRole("combobox")).toHaveTextContent("New");
  });

  it.each([
    ["with a message", "Down", "Down"],
    ["that the app has shown itself", undefined, null],
    ["without an answer", null, NO_ANSWER],
  ])(
    "say that removing a picture failed %s, once",
    async (_name, message, said) => {
      const remove = pendingCallback<[string]>();
      const { user } = show({ onRemoveImage: remove.callback });
      const first = button("Remove this picture: Picture 1 of 2");
      await user.click(first);
      await user.click(button("Remove"));
      await settled();
      expect(isSpinning(first)).toBe(true);
      expect(first).toHaveFocus();
      expect(
        isSpinning(button("Remove this picture: Picture 2 of 2"))
      ).toBe(false);
      // Ignored while the request runs.
      await user.click(button("Remove this picture: Picture 2 of 2"));
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
      await user.click(first);

      if (message === null) await remove.lose();
      else await remove.answer({ ok: false, message });
      if (said === null) expect(toast.error).not.toHaveBeenCalled();
      else expect(toast.error).toHaveBeenCalledWith(said);
      expect(toast.success).not.toHaveBeenCalled();
      expect(remove.callback).toHaveBeenCalledTimes(1);
      expect(first).toHaveFocus();
      expect(isSpinning(first)).toBe(false);

      await user.click(first);
      expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    }
  );
});

describe("deleting an item", () => {
  async function ask(props: Partial<FeedbackItemViewProps> = {}) {
    const calls = show(props);
    const again = async () => {
      await calls.user.click(button("More actions"));
      await calls.user.click(screen.getByRole("menuitem", { name: "Delete" }));
      await settled();
    };
    await again();
    return { ...calls, again };
  }

  it("asks first", async () => {
    const { onDelete, user } = await ask();
    expect(
      screen.getByRole("alertdialog", { name: "Delete this feedback?" })
    ).toBeInTheDocument();
    await user.click(button("Cancel"));
    expect(onDelete).not.toHaveBeenCalled();
  });

  it("tells the app when it is done", async () => {
    const { onDelete, onDeleted, user } = await ask();
    await user.click(button("Delete"));
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalledWith("Feedback deleted.");
    expect(onDeleted).toHaveBeenCalledTimes(1);
    expect(onDeleted).toHaveBeenCalledWith({ stillShown: true });
  });

  it("tells the app when the user has left the item before it was done", async () => {
    const remove = pendingCallback<[]>();
    const { onDeleted, user, leave } = await ask({
      onDelete: remove.callback,
    });
    await user.click(button("Delete"));
    leave();
    await remove.answer({ ok: true });
    expect(onDeleted).toHaveBeenCalledTimes(1);
    expect(onDeleted).toHaveBeenCalledWith({ stillShown: false });
  });

  it.each([
    ["with a message", "Down", "Down"],
    ["that the app has shown itself", undefined, null],
    ["without an answer", null, NO_ANSWER],
  ])("a failure %s leaves the item as it was", async (_name, message, said) => {
    const remove = pendingCallback<[]>();
    const { onDeleted, onReply, user, again } = await ask({
      onDelete: remove.callback,
    });
    await user.click(button("Delete"));
    await settled();
    expect(isSpinning(button("More actions"))).toBe(true);
    expect(button("More actions")).toHaveFocus();
    // Ignored while the request runs.
    await again();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();

    if (message === null) await remove.lose();
    else await remove.answer({ ok: false, message });
    if (said === null) expect(toast.error).not.toHaveBeenCalled();
    else expect(toast.error).toHaveBeenCalledWith(said);
    expect(isSpinning(button("More actions"))).toBe(false);
    expect(onDeleted).not.toHaveBeenCalled();
    expect(remove.callback).toHaveBeenCalledTimes(1);

    await user.type(screen.getByRole("textbox"), "Hi");
    await user.click(button("Send reply"));
    expect(onReply).toHaveBeenCalledTimes(1);
    await again();
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });

  describe("that worked, until the item leaves the screen", () => {
    async function deleted() {
      const calls = await ask();
      await calls.user.click(button("Delete"));
      await settled();
      return calls;
    }

    it("is not asked again, and sends no reply", async () => {
      const { onDelete, onReply, user, again } = await deleted();
      await again();
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
      await sendReply(user);
      expect(onDelete).toHaveBeenCalledTimes(1);
      expect(onReply).not.toHaveBeenCalled();
      expect(toast.error).not.toHaveBeenCalled();
    });

    it("reads and removes nothing", async () => {
      const { onRemoveImage, onRemoveFile, onReadFile, user } = await deleted();
      await user.click(button("Remove this picture: Picture 1 of 2"));
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
      await user.click(button(/^Read file/));
      await user.click(button(/^Remove file/));
      await user.click(button("Remove"));
      expect(onRemoveImage).not.toHaveBeenCalled();
      expect(onReadFile).not.toHaveBeenCalled();
      expect(onRemoveFile).not.toHaveBeenCalled();
    });

    it.each([
      ["picture", "Remove this picture: Picture 1 of 2"],
      ["file", /^Remove file/],
    ])(
      "removes no %s when its dialog was open while the delete was answered",
      async (_kind, name) => {
        const remove = pendingCallback<[]>();
        const { onRemoveImage, onRemoveFile, user } = await ask({
          onDelete: remove.callback,
        });
        await user.click(button("Delete"));
        await settled();
        await user.click(button(name));
        await remove.answer({ ok: true });
        await user.click(button("Remove"));
        await settled();
        expect(onRemoveImage).not.toHaveBeenCalled();
        expect(onRemoveFile).not.toHaveBeenCalled();
        expect(toast.success).toHaveBeenCalledTimes(1);
        expect(toast.error).not.toHaveBeenCalled();
      }
    );

    it("changes no status and no issue link", async () => {
      const { onSetStatus, onSetIssueLink, user } = await deleted();
      act(() => screen.getByRole("combobox").focus());
      await user.keyboard("d");
      await user.click(button("Change the issue link"));
      await user.click(button("Save"));
      expect(onSetStatus).not.toHaveBeenCalled();
      expect(onSetIssueLink).not.toHaveBeenCalled();
      expect(toast.success).toHaveBeenCalledTimes(1);
    });
  });
});

describe("another item in the same place", () => {
  const other = { ...ITEM, id: "other", title: "Another one" };

  it("has no draft, chosen status or open dialog of the one before", async () => {
    const { onDelete, user, update } = show();
    await user.type(screen.getByRole("textbox"), "For the first one");
    act(() => screen.getByRole("combobox").focus());
    await user.keyboard("d");
    expect(screen.getByRole("combobox")).toHaveTextContent("Done");
    await user.click(button("More actions"));
    await user.click(screen.getByRole("menuitem", { name: "Delete" }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();

    update({ item: other });
    await settled();
    expect(screen.getByRole("textbox")).toHaveValue("");
    expect(screen.getByRole("combobox")).toHaveTextContent("New");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(onDelete).not.toHaveBeenCalled();
  });

  it("is not locked by the delete of the one before", async () => {
    const { onReply, user, update } = show();
    await user.click(button("More actions"));
    await user.click(screen.getByRole("menuitem", { name: "Delete" }));
    await user.click(button("Delete"));
    await settled();
    update({ item: other });
    await sendReply(user);
    expect(onReply).toHaveBeenCalledWith("Hi");
  });
});

describe("an item with notes", () => {
  const TEXT = [
    "Two things.",
    "",
    "Notes (1) · Orders · /en/orders · 1440x900",
    '1. "Too small" [element 40,60 80x24] — button "Print" · picture: shot.png',
  ].join("\n");
  const item = {
    ...ITEM,
    text: TEXT,
    images: [{ id: "p1", fileName: "shot.png", mimeType: "image/png" }],
  };
  const column = () =>
    document.querySelector<HTMLElement>(
      '[data-slot="feedback-item-notes-column"]'
    );

  it("has them in a column and under the message, which keeps the sender's words", () => {
    show({ item, notes: readFeedbackNotes(TEXT) });
    expect(screen.getByText("Two things.")).toBeInTheDocument();
    expect(
      screen.getAllByRole("heading", { name: "Notes on the page · 1" })
    ).toHaveLength(2);
    expect(column()).toHaveClass(
      "@3xl/item:max-h-[calc(100dvh-var(--feedback-top,4rem)-2rem)]"
    );
    expect(
      within(column()!).getByRole("link", {
        name: /^The picture sent with note 1/,
      })
    ).toHaveAttribute("href", "/images/p1");
  });

  it("does not show their pictures to a user who may not see them", () => {
    show({
      item,
      notes: readFeedbackNotes(TEXT),
      variant: "drawer",
      actions: { ...EVERY_ACTION, viewImages: false },
    });
    expect(column()).toHaveClass("@3xl/item:max-h-[calc(100dvh-5rem)]");
    expect(
      within(column()!).queryByRole("link", { name: /^The picture/ })
    ).not.toBeInTheDocument();
  });

  it("has no column without notes", () => {
    show();
    expect(column()).toBeNull();
  });
});
