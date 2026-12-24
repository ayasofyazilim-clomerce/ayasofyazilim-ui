import { createEvent, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "@ayasofyazilim-clomerce/ui/components/sonner";
import { FeedbackReplyBox } from "@ayasofyazilim-clomerce/ui/custom/feedback-reply-box";
import {
  elsewhere,
  NO_ANSWER,
  pendingCallback,
} from "./helpers/feedback-answers";

// Slow on a busy machine.
jest.setTimeout(30_000);

jest.mock("@ayasofyazilim-clomerce/ui/components/sonner", () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}));

const field = () => screen.getByRole<HTMLTextAreaElement>("textbox");
const send = () => screen.getByRole("button", { name: "Send reply" });

function setup() {
  const reply = pendingCallback<[string]>();
  render(<FeedbackReplyBox onReply={reply.callback} />);
  return { ...reply, user: userEvent.setup() };
}

describe("FeedbackReplyBox", () => {
  it("sends the trimmed text, empties the box and keeps the focus", async () => {
    const { callback, answer, user } = setup();
    await user.type(field(), "  Soon.  ");
    await user.click(send());
    expect(callback).toHaveBeenCalledWith("Soon.");
    await answer({ ok: true });

    expect(field()).toHaveValue("");
    expect(toast.success).toHaveBeenCalledWith("Reply sent.");
    expect(send()).toHaveFocus();
  });

  it.each(["Control", "Meta"])("sends with %s+Enter", async (key) => {
    const { callback, user } = setup();
    await user.type(field(), `Hi{${key}>}{Enter}{/${key}}`);
    expect(callback).toHaveBeenCalledWith("Hi");
  });

  it("does not send on Enter alone, or while a word is being composed", async () => {
    const { callback, user } = setup();
    await user.type(field(), "Hi{Enter}");
    const composing = createEvent.keyDown(field(), {
      key: "Enter",
      ctrlKey: true,
    });
    Object.defineProperty(composing, "isComposing", { value: true });
    fireEvent(field(), composing);
    expect(callback).not.toHaveBeenCalled();
  });

  it("does not send an empty text", async () => {
    const { callback, user } = setup();
    expect(send()).toHaveAttribute("aria-disabled", "true");
    await user.type(field(), "   ");
    await user.click(send());
    expect(callback).not.toHaveBeenCalled();
  });

  it("ignores input while it sends, and says that it is busy", async () => {
    const { callback, answer, user } = setup();
    await user.type(field(), "Hi");
    await user.dblClick(send());
    await user.type(field(), " there{Control>}{Enter}{/Control}");

    expect(callback).toHaveBeenCalledTimes(1);
    expect(field()).toHaveValue("Hi");
    expect(field()).toBeEnabled();
    expect(field().form).toHaveAttribute("aria-busy", "true");

    await answer({ ok: true });
    expect(field().form).toHaveAttribute("aria-busy", "false");
  });

  describe.each([
    ["the button", send],
    ["the field", field],
  ])("a failure after sending from %s", (_, from) => {
    async function sendFrom() {
      const setupResult = setup();
      const { user } = setupResult;
      await user.type(field(), "Hi");
      if (from === field) await user.keyboard("{Control>}{Enter}{/Control}");
      else await user.click(send());
      return setupResult;
    }

    it.each([
      ["with a message", "Down", "Down"],
      ["that the app has shown itself", undefined, null],
      ["without an answer", null, NO_ANSWER],
    ])("%s keeps the text and the focus", async (_name, message, said) => {
      const { callback, answer, lose, user } = await sendFrom();
      if (message === null) await lose();
      else await answer({ ok: false, message });

      if (said === null) expect(toast.error).not.toHaveBeenCalled();
      else expect(toast.error).toHaveBeenCalledWith(said);
      expect(toast.success).not.toHaveBeenCalled();
      expect(field()).toHaveValue("Hi");
      expect(from()).toHaveFocus();

      await user.click(send());
      expect(callback).toHaveBeenCalledTimes(2);
    });

    it("does not take the focus back from a user who has moved on", async () => {
      const { lose } = await sendFrom();
      const other = elsewhere();
      other.focus();
      await lose();
      expect(toast.error).toHaveBeenCalled();
      expect(other).toHaveFocus();
    });
  });

  it("names the box for the person who sent the item, and takes labels", () => {
    const onReply = jest.fn();
    const { rerender } = render(<FeedbackReplyBox onReply={onReply} />);
    expect(field()).toHaveAccessibleName("Reply to the sender");
    expect(field()).toHaveAccessibleDescription("Ctrl+Enter sends.");
    rerender(<FeedbackReplyBox onReply={onReply} isAuthor />);
    expect(field()).toHaveAccessibleName("Reply in this conversation");
    rerender(
      <FeedbackReplyBox
        onReply={onReply}
        labels={{ reply: { label: "Yanıt", hint: undefined } }}
      />
    );
    expect(field()).toHaveAccessibleName("Yanıt");
    expect(field()).toHaveAccessibleDescription("Ctrl+Enter sends.");
  });
});
