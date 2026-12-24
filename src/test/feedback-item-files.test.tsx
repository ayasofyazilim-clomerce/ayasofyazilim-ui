import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "@ayasofyazilim-clomerce/ui/components/sonner";
import {
  FeedbackItemFiles,
  type FeedbackItemFilesProps,
} from "@ayasofyazilim-clomerce/ui/custom/feedback-item-files";
import type { FeedbackReadResult } from "@ayasofyazilim-clomerce/ui/lib/feedback-item";
import {
  elsewhere,
  isSpinning,
  NO_ANSWER,
  pendingCallback,
  settled,
} from "./helpers/feedback-answers";

// Slow on a busy machine.
jest.setTimeout(30_000);

jest.mock("@ayasofyazilim-clomerce/ui/components/sonner", () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}));

const LOG = {
  id: "a",
  fileName: "crash.log",
  mimeType: "text/x-log",
  sizeBytes: 1536,
  creationTime: "2026-03-05T14:00:00Z",
};
const PDF = { id: "b", mimeType: "application/pdf", sizeBytes: 10 };

function show(props: Partial<FeedbackItemFilesProps> = {}) {
  render(
    <FeedbackItemFiles
      files={[LOG, PDF]}
      actions={{ readFile: true, downloadFile: true, deleteFile: true }}
      locale="en"
      formatTime={(iso) => `at ${iso}`}
      fileHref={(id) => `/files/${id}`}
      onReadFile={jest.fn()}
      onRemoveFile={jest.fn()}
      {...props}
    />
  );
  return userEvent.setup();
}

const button = (name: RegExp | string) => screen.getByRole("button", { name });

describe("FeedbackItemFiles", () => {
  it("names a file by its name, else by its type", () => {
    show();
    expect(
      screen.getByRole("region", { name: "Files (2)" })
    ).toBeInTheDocument();
    const [log, pdf] = screen.getAllByRole("listitem");
    expect(log).toHaveTextContent(
      "crash.logLog file · 1.5 KB · at 2026-03-05T14:00:00Z"
    );
    expect(within(pdf!).getByText("PDF document")).toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: "Download file 1 of 2: crash.log, Log file, 1.5 KB",
      })
    ).toHaveAttribute("href", "/files/a");
  });

  it("writes the size in the reader's language and units", () => {
    show({
      locale: "tr",
      labels: { files: { sizeUnits: ["bayt", "KiB"] } },
    });
    expect(screen.getByText(/1,5 KiB/)).toBeInTheDocument();
    expect(screen.getByText(/10 bayt/)).toBeInTheDocument();
  });

  it.each([-1, Number.NaN, Number.POSITIVE_INFINITY, undefined])(
    "leaves out a size that is not one: %s",
    (sizeBytes) => {
      show({ files: [{ ...LOG, sizeBytes }] });
      expect(screen.getByRole("listitem")).toHaveTextContent(
        /^crash\.logLog file · at/
      );
      expect(
        button("Read file 1 of 1: crash.log, Log file")
      ).toBeInTheDocument();
    }
  );

  it("leaves out a time that cannot be read", () => {
    const formatTime = (iso: string) => new Date(iso).toISOString();
    show({ files: [{ ...LOG, creationTime: "soon" }], formatTime });
    expect(screen.getByText("Log file · 1.5 KB")).toBeInTheDocument();
  });

  it("draws nothing without files", () => {
    show({ files: [{ fileName: "no-id.txt" }] });
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
  });

  it("offers reading only for a text file", () => {
    show();
    expect(screen.getAllByRole("button", { name: /^Read/ })).toHaveLength(1);
  });

  it("hides an action that is not allowed or has no callback", () => {
    const none = { readFile: false, downloadFile: false, deleteFile: false };
    show({ actions: none });
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("hides an action without a callback", () => {
    show({ onReadFile: undefined, onRemoveFile: undefined });
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("reading a file", () => {
  const setup = () => {
    const read = pendingCallback<[string], FeedbackReadResult>();
    return { ...read, user: show({ onReadFile: read.callback }) };
  };

  it("shows it as plain text, and reads it once", async () => {
    const { callback, answer, user } = setup();
    await user.click(button(/^Read/));
    expect(callback).toHaveBeenCalledWith("a");
    expect(screen.getByRole("status")).toHaveTextContent("Reading the file…");
    await answer({ ok: true, text: "<b>Inside</b>", truncated: true });

    expect(
      screen.getByRole("region", { name: /^Content of file 1 of 2/ })
    ).toHaveTextContent("<b>Inside</b>");
    expect(
      screen.getByText(/Only the start of the file is shown/)
    ).toBeInTheDocument();

    await user.click(button(/^Hide/));
    await user.click(button(/^Read/));
    expect(screen.getByText("<b>Inside</b>")).toBeInTheDocument();
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it("says that a file is empty", async () => {
    const { answer, user } = setup();
    await user.click(button(/^Read/));
    await answer({ ok: true, text: "" });
    expect(screen.getByText("This file has no text.")).toBeInTheDocument();
  });

  it("does not read twice on a double click", async () => {
    const { callback, user } = setup();
    await user.dblClick(button(/^Read/));
    await user.click(button(/^Read/));
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it.each([
    [
      "has no text",
      { ok: false, noText: true, message: "415" } as const,
      "This file has no text to show. Download it instead.",
    ],
    ["fails with a message", { ok: false, message: "Down" } as const, "Down"],
    ["gets no answer", null, NO_ANSWER],
    ["fails and the app has said so", { ok: false } as const, null],
  ])(
    "that %s says so in the row and can be read again",
    async (_name, result, said) => {
      const { callback, answer, lose, user } = setup();
      await user.click(button(/^Read/));
      if (result) await answer(result);
      else await lose();

      expect(screen.queryByRole("status")).not.toBeInTheDocument();
      if (said === null) {
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        expect(button(/^Read/)).toHaveFocus();
      } else {
        expect(screen.getByRole("alert")).toHaveTextContent(said);
        await user.click(button(/^Hide/));
      }
      expect(toast.error).not.toHaveBeenCalled();

      await user.click(button(/^Read/));
      expect(callback).toHaveBeenCalledTimes(2);
      await answer({ ok: true, text: "Inside" });
      expect(screen.getByText("Inside")).toBeInTheDocument();
    }
  );
});

describe("removing a file", () => {
  const removeButton = () => button(/^Remove file 1 of 2/);
  const setup = async () => {
    const remove = pendingCallback<[string]>();
    const user = show({ onRemoveFile: remove.callback });
    await user.click(removeButton());
    return { ...remove, user };
  };

  it("asks first, and Cancel returns the focus", async () => {
    const { callback, user } = await setup();
    expect(
      screen.getByRole("alertdialog", { name: "Remove this file?" })
    ).toBeInTheDocument();
    await user.click(button("Cancel"));
    await settled();
    expect(callback).not.toHaveBeenCalled();
    expect(removeButton()).toHaveFocus();
  });

  it("removes once, also when it is asked again before the row goes", async () => {
    const { callback, answer, user } = await setup();
    await user.click(button("Remove"));
    await settled();
    expect(callback).toHaveBeenCalledWith("a");
    expect(isSpinning(removeButton())).toBe(true);
    expect(removeButton()).toHaveFocus();
    expect(isSpinning(button(/^Remove file 2 of 2/))).toBe(false);
    // While the request runs, for any file; then for this one.
    await user.click(button(/^Remove file 2 of 2/));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    await answer({ ok: true });
    expect(toast.success).toHaveBeenCalledWith("File removed.");
    expect(isSpinning(removeButton())).toBe(false);
    await user.click(removeButton());
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["with a message", "Down", "Down"],
    ["that the app has shown itself", undefined, null],
    ["without an answer", null, NO_ANSWER],
  ])(
    "a failure %s keeps the focus and can be tried again",
    async (_name, message, said) => {
      const { answer, lose, user } = await setup();
      await user.click(button("Remove"));
      await settled();
      if (message === null) await lose();
      else await answer({ ok: false, message });
      if (said === null) expect(toast.error).not.toHaveBeenCalled();
      else expect(toast.error).toHaveBeenCalledWith(said);
      expect(removeButton()).toHaveFocus();
      await user.click(removeButton());
      expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    }
  );

  it("does not take the focus back from a user who has moved on", async () => {
    const { lose, user } = await setup();
    await user.click(button("Remove"));
    await settled();
    const other = elsewhere();
    other.focus();
    await lose();
    expect(toast.error).toHaveBeenCalled();
    expect(other).toHaveFocus();
  });
});
