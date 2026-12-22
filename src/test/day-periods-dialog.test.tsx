import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DayPeriodsDialog } from "../custom/day-periods-dialog";
import type { DayStripKind } from "../custom/day-strip";
import type { DayPeriod } from "../lib/day-periods";

const kinds: DayStripKind[] = [
  { id: "focus", label: "Focus" },
  { id: "meeting", label: "Meeting" },
  { id: "free", label: "Free", empty: true },
];

function setup(value: DayPeriod[], extra?: React.ReactNode) {
  const onApply = jest.fn();
  const onOpenChange = jest.fn();
  render(
    <DayPeriodsDialog
      open
      onOpenChange={onOpenChange}
      value={value}
      kinds={kinds}
      onApply={onApply}
    >
      {extra}
    </DayPeriodsDialog>,
  );
  return { onApply, onOpenChange, user: userEvent.setup() };
}

const type = (input: HTMLElement, value: string) =>
  fireEvent.change(input, { target: { value } });

const startOf = (row: number) =>
  screen.getAllByRole("textbox", { name: "Start" })[row]!;
const endOf = (row: number) =>
  screen.getAllByRole("textbox", { name: "End" })[row]!;

describe("DayPeriodsDialog", () => {
  it("starts from the value, one row per period", () => {
    setup([
      { start: 360, end: 720, kind: "focus" },
      { start: 780, end: 1440, kind: "meeting" },
    ]);
    expect(startOf(0)).toHaveValue("06:00");
    expect(endOf(1)).toHaveValue("24:00");
    expect(screen.getAllByRole("combobox", { name: "Kind" })).toHaveLength(2);
  });

  it("applies the rows as periods and closes", async () => {
    const { onApply, onOpenChange, user } = setup([
      { start: 360, end: 720, kind: "focus" },
    ]);
    type(endOf(0), "1300");
    await user.click(screen.getByRole("button", { name: "Apply" }));
    expect(onApply).toHaveBeenCalledWith([
      { start: 360, end: 780, kind: "focus" },
    ]);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("adds a row that starts where the last one ended, and removes one", async () => {
    const { user } = setup([{ start: 360, end: 720, kind: "focus" }]);
    await user.click(screen.getByRole("button", { name: "Add period" }));
    expect(startOf(1)).toHaveValue("12:00");
    expect(startOf(1)).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Remove period 1" }));
    expect(screen.getAllByRole("textbox", { name: "Start" })).toHaveLength(1);
    expect(startOf(0)).toHaveValue("12:00");
  });

  it("applies an empty list as an empty day", async () => {
    const { onApply, user } = setup([{ start: 360, end: 720, kind: "focus" }]);
    await user.click(screen.getByRole("button", { name: "Remove period 1" }));
    expect(
      screen.getByText("No periods: the whole day is empty."),
    ).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Apply" }));
    expect(onApply).toHaveBeenCalledWith([]);
  });

  it("refuses a time off the block size and names the field", async () => {
    const { onApply, user } = setup([{ start: 360, end: 720, kind: "focus" }]);
    type(startOf(0), "06:10");
    await user.click(screen.getByRole("button", { name: "Apply" }));
    expect(onApply).not.toHaveBeenCalled();
    expect(startOf(0)).toHaveAttribute("aria-invalid", "true");
    expect(startOf(0)).toHaveFocus();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Times must be on 30-minute steps.",
    );
    expect(startOf(0).getAttribute("aria-describedby")).toBe(
      screen.getByRole("alert").id,
    );
  });

  it("refuses text that is not a time, a backward period and an overlap", async () => {
    const { onApply, user } = setup([
      { start: 360, end: 720, kind: "focus" },
      { start: 780, end: 900, kind: "meeting" },
    ]);
    type(startOf(0), "soon");
    type(endOf(1), "12:00");
    await user.click(screen.getByRole("button", { name: "Apply" }));
    const alerts = screen.getAllByRole("alert").map((a) => a.textContent);
    expect(alerts).toContain("Type a time as 06:00 (24:00 ends the day).");
    expect(alerts).toContain("The end must be after the start.");

    type(startOf(0), "06:00");
    type(startOf(1), "11:00");
    type(endOf(1), "14:00");
    expect(screen.getByRole("alert")).toHaveTextContent("overlaps");
    await user.click(screen.getByRole("button", { name: "Apply" }));
    expect(onApply).not.toHaveBeenCalled();
  });

  it("asks for a kind on a new row", async () => {
    const { onApply, user } = setup([]);
    await user.click(screen.getByRole("button", { name: "Add period" }));
    type(startOf(0), "08:00");
    type(endOf(0), "09:00");
    await user.click(screen.getByRole("button", { name: "Apply" }));
    expect(onApply).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("Pick a kind.");
  });

  it("shows the extra content and cancels without applying", async () => {
    const { onApply, onOpenChange, user } = setup(
      [],
      <label>
        Comment
        <input />
      </label>,
    );
    expect(screen.getByLabelText("Comment")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onApply).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("names each row's group and the close button from labels", () => {
    render(
      <DayPeriodsDialog
        open
        onOpenChange={() => {}}
        value={[{ start: 360, end: 720, kind: "focus" }]}
        kinds={kinds}
        onApply={() => {}}
        labels={{ row: (n) => `Zeitraum ${n}`, close: "Schließen" }}
      />
    );
    expect(screen.getByRole("group", { name: "Zeitraum 1" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Schließen" })).toBeInTheDocument();
  });

  it("gives focus back to what had it when it closes", async () => {
    function Host() {
      const [open, setOpen] = React.useState(false);
      return (
        <>
          <button onClick={() => setOpen(true)}>Times</button>
          <DayPeriodsDialog open={open} onOpenChange={setOpen} value={[]} kinds={kinds} onApply={() => {}} />
        </>
      );
    }
    const user = userEvent.setup();
    render(<Host />);
    await user.click(screen.getByRole("button", { name: "Times" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("button", { name: "Times" })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Times" }));
    await user.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: "Times" })).toHaveFocus();
  });

  it("takes the error texts, placeholders and focus after a removal from the page", async () => {
    render(
      <DayPeriodsDialog
        open
        onOpenChange={() => {}}
        value={[{ start: 360, end: 720, kind: "focus" }]}
        kinds={kinds}
        onApply={() => {}}
        labels={{
          startPlaceholder: "from",
          endPlaceholder: "to",
          errors: { "off-grid": (n) => `Nur ${n}` },
        }}
      />
    );
    const user = userEvent.setup();
    type(startOf(0), "06:10");
    await user.click(screen.getByRole("button", { name: "Apply" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Nur 30");
    await user.click(screen.getByRole("button", { name: "Add period" }));
    expect(screen.getAllByPlaceholderText("from")).toHaveLength(2);
    await user.click(screen.getByRole("button", { name: "Remove period 2" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Add period" })).toHaveFocus());
  });

  it("takes its texts from labels", () => {
    render(
      <DayPeriodsDialog
        open
        onOpenChange={() => {}}
        value={[]}
        kinds={kinds}
        onApply={() => {}}
        labels={{ title: "Saatler", apply: "Uygula", add: "Ekle" }}
      />,
    );
    expect(screen.getByRole("dialog", { name: "Saatler" })).toBeInTheDocument();
    expect(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Uygula",
      }),
    ).toBeVisible();
  });

  it("starts from the same clean day the strip shows when the value overlaps", async () => {
    const { onApply, user } = setup([
      { start: 0, end: 1440, kind: "focus" },
      { start: 600, end: 720, kind: "free" },
    ]);
    expect(screen.getAllByRole("group", { name: /^Period/ })).toHaveLength(2);
    expect(endOf(0)).toHaveValue("10:00");
    expect(startOf(1)).toHaveValue("12:00");
    await user.click(screen.getByRole("button", { name: "Apply" }));
    expect(onApply).toHaveBeenCalledWith([
      { start: 0, end: 600, kind: "focus" },
      { start: 720, end: 1440, kind: "focus" },
    ]);
  });

  it("shows the id of a kind it does not know instead of an empty field", () => {
    setup([{ start: 0, end: 60, kind: "zz" }]);
    expect(screen.getByRole("combobox", { name: "Kind" })).toHaveTextContent(
      "zz",
    );
  });

  it("gives focus to the element returnFocusTo names when it closes", async () => {
    function Host() {
      const [open, setOpen] = React.useState(false);
      const owner = React.useRef<HTMLButtonElement>(null);
      return (
        <>
          <button ref={owner}>Menu</button>
          <button onClick={() => setOpen(true)}>Opener</button>
          <DayPeriodsDialog
            open={open}
            onOpenChange={setOpen}
            value={[]}
            kinds={kinds}
            onApply={() => {}}
            returnFocusTo={() => owner.current}
          />
        </>
      );
    }
    const user = userEvent.setup();
    render(<Host />);
    await user.click(screen.getByRole("button", { name: "Opener" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Menu" })).toHaveFocus(),
    );
  });

  it("takes endPlaceholder for the end field", () => {
    render(
      <DayPeriodsDialog
        open
        onOpenChange={() => {}}
        value={[{ start: 0, end: 60, kind: "focus" }]}
        kinds={kinds}
        onApply={() => {}}
        labels={{ endPlaceholder: "until" }}
      />,
    );
    expect(screen.getByPlaceholderText("until")).toBe(endOf(0));
  });

  it("does not submit a form around it when Apply is pressed", async () => {
    const outer = jest.fn((event: React.FormEvent) => event.preventDefault());
    const onApply = jest.fn();
    const user = userEvent.setup();
    render(
      <form onSubmit={outer}>
        <DayPeriodsDialog
          open
          onOpenChange={() => {}}
          value={[{ start: 0, end: 60, kind: "focus" }]}
          kinds={kinds}
          onApply={onApply}
        />
      </form>,
    );
    await user.click(screen.getByRole("button", { name: "Apply" }));
    expect(onApply).toHaveBeenCalledTimes(1);
    expect(outer).not.toHaveBeenCalled();
  });

  describe("returnFocusTo that cannot take focus", () => {
    function Host({ target }: { target: () => HTMLElement | null }) {
      const [open, setOpen] = React.useState(false);
      return (
        <>
          <button onClick={() => setOpen(true)}>Opener</button>
          <button id="plain">Plain</button>
          <DayPeriodsDialog
            open={open}
            onOpenChange={setOpen}
            value={[]}
            kinds={kinds}
            onApply={() => {}}
            returnFocusTo={target}
          />
        </>
      );
    }
    const closeAndCheck = async (target: () => HTMLElement | null) => {
      const user = userEvent.setup();
      render(<Host target={target} />);
      await user.click(screen.getByRole("button", { name: "Opener" }));
      await user.click(screen.getByRole("button", { name: "Cancel" }));
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Opener" })).toHaveFocus(),
      );
    };

    it("falls back to the opener when the element was removed", async () => {
      const gone = document.createElement("button");
      await closeAndCheck(() => gone);
    });

    it("falls back to the opener when the element is disabled", async () => {
      const off = document.createElement("button");
      off.disabled = true;
      document.body.appendChild(off);
      await closeAndCheck(() => off);
      off.remove();
    });

    it("keeps focus that a wrapper passed to its child", async () => {
      const wrapper = document.createElement("div");
      const child = document.createElement("button");
      wrapper.appendChild(child);
      wrapper.focus = () => child.focus();
      document.body.appendChild(wrapper);
      const user = userEvent.setup();
      render(<Host target={() => wrapper} />);
      await user.click(screen.getByRole("button", { name: "Opener" }));
      await user.click(screen.getByRole("button", { name: "Cancel" }));
      await waitFor(() => expect(child).toHaveFocus());
      wrapper.remove();
    });

    it("keeps focus on a target inside an open shadow root", async () => {
      const host = document.createElement("div");
      const shadow = host.attachShadow({ mode: "open" });
      const inner = document.createElement("button");
      shadow.appendChild(inner);
      document.body.appendChild(host);
      const user = userEvent.setup();
      render(<Host target={() => inner} />);
      await user.click(screen.getByRole("button", { name: "Opener" }));
      await user.click(screen.getByRole("button", { name: "Cancel" }));
      await waitFor(() => expect(shadow.activeElement).toBe(inner));
      expect(screen.getByRole("button", { name: "Opener" })).not.toHaveFocus();
      host.remove();
    });

    it("keeps the default when it returns null", async () => {
      await closeAndCheck(() => null);
    });
  });
});
