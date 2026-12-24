import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "@ayasofyazilim-clomerce/ui/components/sonner";
import { FeedbackIssueLinkDialog } from "@ayasofyazilim-clomerce/ui/custom/feedback-issue-link-dialog";
import { NO_ANSWER, pendingCallback } from "./helpers/feedback-answers";

// Many clicks through dialogs: slow on a busy machine.
jest.setTimeout(30_000);

jest.mock("@ayasofyazilim-clomerce/ui/components/sonner", () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}));

const STORED = "https://tracker.example/1";
const NEXT = "https://tracker.example/2";
const field = () => screen.getByRole<HTMLInputElement>("textbox");
const button = (name: string) => screen.getByRole("button", { name });
const dialog = () => screen.queryByRole("dialog");

async function setup(issueLink: string | null = STORED) {
  const save = pendingCallback<[string | null]>();
  const user = userEvent.setup();
  render(
    <FeedbackIssueLinkDialog
      issueLink={issueLink}
      onSetIssueLink={save.callback}
    />
  );
  const opener = button(issueLink ? "Change the issue link" : "Link an issue");
  await user.click(opener);
  return { ...save, user, opener };
}

describe("FeedbackIssueLinkDialog", () => {
  it("saves the trimmed address, closes and returns the focus", async () => {
    const { callback, answer, user, opener } = await setup(null);
    expect(
      screen.queryByRole("button", { name: "Remove link" })
    ).not.toBeInTheDocument();
    await user.click(field());
    await user.paste(` ${NEXT} `);
    await user.click(button("Save"));
    expect(callback).toHaveBeenCalledWith(NEXT);
    await answer({ ok: true });
    expect(dialog()).not.toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith("Issue link saved.");
    await waitFor(() => expect(opener).toHaveFocus());
  });

  it("removes the link with its button or an empty field", async () => {
    const { callback, answer, user } = await setup();
    await user.click(button("Remove link"));
    expect(callback).toHaveBeenLastCalledWith(null);
    await answer({ ok: false });
    await user.clear(field());
    await user.click(button("Save"));
    expect(callback).toHaveBeenLastCalledWith(null);
    await answer({ ok: true });
    expect(toast.success).toHaveBeenCalledWith("Issue link removed.");
  });

  it("refuses what is not an http(s) address, and says so at the field", async () => {
    const { callback, user } = await setup(null);
    await user.click(field());
    await user.paste("tracker.example/7");
    await user.keyboard("{Enter}");
    expect(callback).not.toHaveBeenCalled();
    expect(field()).toBeInvalid();
    expect(field()).toHaveAccessibleDescription(
      "Enter an absolute http or https address with no user name."
    );
    await user.type(field(), "x");
    expect(field()).toBeValid();
  });

  it("Cancel returns the focus and forgets what was typed", async () => {
    const { callback, user, opener } = await setup();
    await user.type(field(), "abc");
    await user.click(button("Cancel"));
    await waitFor(() => expect(opener).toHaveFocus());
    await user.click(opener);
    expect(field()).toHaveValue(STORED);
    expect(callback).not.toHaveBeenCalled();
  });

  it("stays open and ignores input while it saves", async () => {
    const { callback, user } = await setup();
    await user.dblClick(button("Save"));
    await user.type(field(), "abc{Enter}");
    await user.click(button("Remove link"));
    await user.click(button("Cancel"));
    await user.keyboard("{Escape}");
    expect(callback).toHaveBeenCalledTimes(1);
    expect(dialog()).toBeInTheDocument();
    expect(field()).toHaveValue(STORED);
  });

  it.each([
    ["the save button", () => button("Save"), "Down", "Down"],
    ["the save button", () => button("Save"), undefined, null],
    ["the save button", () => button("Save"), null, NO_ANSWER],
    ["Enter in the field", field, null, NO_ANSWER],
    ["the remove button", () => button("Remove link"), null, NO_ANSWER],
  ])(
    "keeps the input and the focus when %s fails",
    async (_name, from, message, said) => {
      const { callback, answer, lose, user } = await setup();
      await user.clear(field());
      await user.paste(NEXT);
      if (from === field) await user.keyboard("{Enter}");
      else await user.click(from());
      if (message === null) await lose();
      else await answer({ ok: false, message });

      if (said === null) expect(toast.error).not.toHaveBeenCalled();
      else expect(toast.error).toHaveBeenCalledWith(said);
      expect(field()).toHaveValue(NEXT);
      expect(from()).toHaveFocus();

      await user.click(button("Save"));
      expect(callback).toHaveBeenCalledTimes(2);
      await answer({ ok: true });
      expect(dialog()).not.toBeInTheDocument();
    }
  );

  it("does not take the focus back from a user who has moved on", async () => {
    const { lose, user } = await setup();
    await user.click(button("Save"));
    act(() => button("Cancel").focus());
    await lose();
    expect(toast.error).toHaveBeenCalled();
    expect(button("Cancel")).toHaveFocus();
  });
});
