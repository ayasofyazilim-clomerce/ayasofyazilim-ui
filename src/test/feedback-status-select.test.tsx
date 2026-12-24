import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "@ayasofyazilim-clomerce/ui/components/sonner";
import { FeedbackStatusSelect } from "@ayasofyazilim-clomerce/ui/custom/feedback-status-select";
import {
  elsewhere,
  NO_ANSWER,
  pendingCallback,
  settled,
} from "./helpers/feedback-answers";

// Slow on a busy machine.
jest.setTimeout(30_000);

jest.mock("@ayasofyazilim-clomerce/ui/components/sonner", () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}));

const trigger = () => screen.getByRole("combobox", { hidden: true });

function setup() {
  const save = pendingCallback<[string]>();
  const user = userEvent.setup();
  const view = (status: string, loadKey?: unknown) => (
    <FeedbackStatusSelect
      status={status}
      onSetStatus={save.callback}
      loadKey={loadKey}
    />
  );
  const { rerender } = render(view("New"));
  const choose = async (name: string) => {
    act(() => trigger().focus());
    await user.keyboard("{Enter}");
    act(() => screen.getByRole("option", { name }).focus());
    await user.keyboard("{Enter}");
    await settled();
  };
  return {
    ...save,
    user,
    choose,
    show: (status: string, loadKey?: unknown) =>
      rerender(view(status, loadKey)),
  };
}

describe("FeedbackStatusSelect", () => {
  it("saves at once and shows the new status while it saves", async () => {
    const { callback, answer, choose } = setup();
    expect(trigger()).toHaveAccessibleName("Status");
    await choose("Under review");
    expect(callback).toHaveBeenCalledWith("UnderReview");
    expect(trigger()).toHaveTextContent("Under review");
    await answer({ ok: true });
    expect(toast.success).toHaveBeenCalledWith(
      "Status changed to Under review."
    );
    expect(trigger()).toHaveTextContent("Under review");
  });

  it("does not save the status it has", async () => {
    const { callback, choose } = setup();
    await choose("New");
    expect(callback).not.toHaveBeenCalled();
  });

  it("ignores input while it saves, keeps the focus and says that it is busy", async () => {
    const { callback, choose, user } = setup();
    await choose("Planned");
    expect(trigger()).toHaveFocus();
    expect(trigger()).toBeEnabled();
    expect(trigger()).toHaveAttribute("aria-busy", "true");

    await user.keyboard("{Enter}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    // Radix also chooses by a typed letter, with the list closed.
    await user.keyboard("d");
    expect(callback).toHaveBeenCalledTimes(1);
    expect(trigger()).toHaveTextContent("Planned");
  });

  it.each([
    ["with a message", "Down", "Down"],
    ["that the app has shown itself", undefined, null],
    ["without an answer", null, NO_ANSWER],
  ])(
    "a failure %s puts the old status back and keeps the focus",
    async (_name, message, said) => {
      const { callback, answer, lose, choose } = setup();
      await choose("Planned");
      if (message === null) await lose();
      else await answer({ ok: false, message });

      if (said === null) expect(toast.error).not.toHaveBeenCalled();
      else expect(toast.error).toHaveBeenCalledWith(said);
      expect(trigger()).toHaveTextContent("New");
      expect(trigger()).toHaveFocus();

      await choose("Planned");
      expect(callback).toHaveBeenCalledTimes(2);
    }
  );

  it("does not take the focus back from a user who has moved on", async () => {
    const { lose, choose } = setup();
    await choose("Planned");
    const other = elsewhere();
    other.focus();
    await lose();
    expect(toast.error).toHaveBeenCalled();
    expect(other).toHaveFocus();
  });

  it("shows the status that the app loads next, a colleague's too", async () => {
    const { answer, choose, show } = setup();
    await choose("Planned");
    await answer({ ok: true });
    show("Done");
    expect(trigger()).toHaveTextContent("Done");
  });

  it("keeps a saved status until the next load, then shows what was loaded", async () => {
    const { answer, choose, show } = setup();
    show("New", 1);
    await choose("Planned");
    // Loaded before the service had the new one.
    show("New", 2);
    expect(trigger()).toHaveTextContent("Planned");
    await answer({ ok: true });
    show("New", 2);
    expect(trigger()).toHaveTextContent("Planned");
    // Someone has set it back.
    show("New", 3);
    expect(trigger()).toHaveTextContent("New");
  });

  it.each(["OnHold", "constructor"])(
    "shows the raw name of a status it does not know: %s",
    (status) => {
      render(<FeedbackStatusSelect status={status} onSetStatus={jest.fn()} />);
      expect(trigger()).toHaveTextContent(status);
    }
  );
});
