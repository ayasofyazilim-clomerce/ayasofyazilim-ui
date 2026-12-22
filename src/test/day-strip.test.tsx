import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  DayStrip,
  DayStripHours,
  DayStripLegend,
  type DayStripKind,
} from "../custom/day-strip";
import type { DayPeriod } from "../lib/day-periods";

const kinds: DayStripKind[] = [
  { id: "focus", label: "Focus" },
  { id: "meeting", label: "Meeting" },
  { id: "free", label: "Free", empty: true },
];

// jsdom has no PointerEvent: a MouseEvent carries the coordinates we need.
class TestPointerEvent extends MouseEvent {
  pointerId: number;
  pointerType: string;
  isPrimary: boolean;
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    this.pointerId = init.pointerId ?? 1;
    this.pointerType = init.pointerType ?? "mouse";
    this.isPrimary = init.isPrimary ?? true;
  }
}
beforeAll(() => {
  (window as unknown as { PointerEvent: unknown }).PointerEvent =
    TestPointerEvent;
});

// The track is 480px wide: 10px per block at 30 minutes.
const WIDTH = 480;
const track = () => screen.getByRole("grid");
function sizeTrack() {
  track().getBoundingClientRect = () =>
    ({
      left: 0,
      top: 0,
      width: WIDTH,
      height: 32,
      right: WIDTH,
      bottom: 32,
    }) as DOMRect;
}
const x = (block: number) => block * (WIDTH / 48) + 2;
const cell = (index: number) =>
  track().querySelector<HTMLElement>(`[data-index="${index}"]`)!;
const kindsOf = () =>
  Array.from(track().querySelectorAll("[data-kind]")).map((n) =>
    n.getAttribute("data-kind"),
  );

function Harness({
  initial = [],
  onChange,
  brush = "focus",
  ...rest
}: {
  initial?: DayPeriod[];
  onChange?: (periods: DayPeriod[]) => void;
  brush?: string | null;
} & Partial<React.ComponentProps<typeof DayStrip>>) {
  const [value, setValue] = React.useState<DayPeriod[]>(initial);
  return (
    <DayStrip
      kinds={kinds}
      label="Monday"
      brush={brush}
      value={value}
      onValueChange={(next) => {
        setValue(next);
        onChange?.(next);
      }}
      {...rest}
    />
  );
}

describe("DayStrip rendering", () => {
  it("is a labelled group of 48 blocks, each named with its time range and kind", () => {
    render(<Harness initial={[{ start: 360, end: 390, kind: "focus" }]} />);
    expect(screen.getByRole("group", { name: "Monday" })).toBeInTheDocument();
    expect(screen.getAllByRole("gridcell")).toHaveLength(48);
    expect(
      screen.getByRole("gridcell", { name: "06:00 to 06:30, Focus" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("gridcell", { name: "23:30 to 24:00, Free" }),
    ).toBeInTheDocument();
  });

  it("cuts the day into 24 or 96 blocks for 60 or 15 minutes", () => {
    const { rerender } = render(
      <DayStrip kinds={kinds} label="d" value={[]} blockMinutes={60} />,
    );
    expect(screen.getAllByRole("gridcell")).toHaveLength(24);
    rerender(<DayStrip kinds={kinds} label="d" value={[]} blockMinutes={15} />);
    expect(screen.getAllByRole("gridcell")).toHaveLength(96);
  });

  it("takes its texts from labels", () => {
    render(
      <DayStrip
        kinds={kinds}
        label="d"
        value={[]}
        labels={{ block: ({ start, kind }) => `${kind} at ${start}` }}
      />,
    );
    expect(
      screen.getByRole("gridcell", { name: "Free at 00:00" }),
    ).toBeVisible();
  });

  it("renders a summary, a note and a changed marker", () => {
    render(
      <Harness
        initial={[{ start: 360, end: 480, kind: "focus" }]}
        changed
        note="Saved at noon"
        summary={({ totals }) => <span>{(totals.focus ?? 0) / 60} h</span>}
      />,
    );
    expect(screen.getByText("2 h")).toBeInTheDocument();
    expect(screen.getByText("Saved at noon")).toBeInTheDocument();
    expect(screen.getByText("Changed")).toBeInTheDocument();
  });

  it("shows a kind it does not know without dropping it", () => {
    render(<Harness initial={[{ start: 0, end: 30, kind: "zz" }]} />);
    expect(cell(0)).toHaveAttribute("data-kind", "zz");
    expect(cell(0)).toHaveAccessibleName("00:00 to 00:30, zz");
  });

  it("adds a neutral empty kind when none has `empty`", () => {
    render(<DayStrip kinds={[{ id: "focus", label: "Focus" }]} label="d" value={[]} />);
    expect(cell(0)).toHaveAccessibleName("00:00 to 00:30, Empty");
  });

  it("draws the hour labels on their own", () => {
    const { container } = render(<DayStripHours />);
    expect(container.textContent).toContain("00");
    expect(container.textContent).toContain("23");
  });
});

describe("DayStrip drag painting", () => {
  it("paints the blocks between press and release, once, on release", () => {
    const onChange = jest.fn();
    render(<Harness onChange={onChange} />);
    sizeTrack();
    fireEvent.pointerDown(cell(12), { clientX: x(12), button: 0 });
    fireEvent.pointerMove(track(), { clientX: x(14) });
    expect(onChange).not.toHaveBeenCalled(); // a draft only
    expect(kindsOf().slice(12, 15)).toEqual(["focus", "focus", "focus"]);
    fireEvent.pointerUp(track(), { clientX: x(14) });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith([
      { start: 360, end: 450, kind: "focus" },
    ]);
  });

  it("leaves focus on the block where the drag started, the one tab stop", () => {
    render(<Harness />);
    sizeTrack();
    fireEvent.pointerDown(cell(5), { clientX: x(5) });
    fireEvent.pointerMove(track(), { clientX: x(9) });
    fireEvent.pointerUp(track(), { clientX: x(9) });
    expect(cell(5)).toHaveFocus();
    const stops = track().querySelectorAll('[tabindex="0"]');
    expect(stops).toHaveLength(1);
    expect(stops[0]).toBe(cell(5));
  });

  it("paints backwards too, and a second drag repaints", () => {
    const onChange = jest.fn();
    render(
      <Harness
        initial={[{ start: 360, end: 450, kind: "focus" }]}
        brush="meeting"
        onChange={onChange}
      />,
    );
    sizeTrack();
    fireEvent.pointerDown(cell(13), { clientX: x(13) });
    fireEvent.pointerMove(track(), { clientX: x(12) });
    fireEvent.pointerUp(track(), { clientX: x(12) });
    expect(onChange).toHaveBeenLastCalledWith([
      { start: 360, end: 420, kind: "meeting" },
      { start: 420, end: 450, kind: "focus" },
    ]);
  });

  it("clears with the empty kind", () => {
    const onChange = jest.fn();
    render(
      <Harness
        initial={[{ start: 360, end: 450, kind: "focus" }]}
        brush="free"
        onChange={onChange}
      />,
    );
    sizeTrack();
    fireEvent.pointerDown(cell(12), { clientX: x(12) });
    fireEvent.pointerUp(track(), { clientX: x(14) });
    expect(onChange).toHaveBeenCalledWith([]);
  });

  it("discards the draft on Escape and on pointercancel", () => {
    const onChange = jest.fn();
    render(<Harness onChange={onChange} />);
    sizeTrack();
    fireEvent.pointerDown(cell(2), { clientX: x(2) });
    fireEvent.pointerMove(track(), { clientX: x(5) });
    expect(kindsOf()[4]).toBe("focus");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(kindsOf()[4]).toBe("free");
    fireEvent.pointerUp(track(), { clientX: x(5) });
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.pointerDown(cell(2), { clientX: x(2) });
    fireEvent.pointerCancel(track());
    expect(kindsOf()[2]).toBe("free");
    fireEvent.pointerUp(track(), { clientX: x(2) });
    expect(onChange).not.toHaveBeenCalled();
  });

  it("does nothing without a brush, when read only, or when disabled", () => {
    for (const props of [
      { brush: null },
      { readOnly: true },
      { disabled: true },
    ]) {
      const onChange = jest.fn();
      const { unmount } = render(<Harness onChange={onChange} {...props} />);
      sizeTrack();
      fireEvent.pointerDown(cell(2), { clientX: x(2) });
      fireEvent.pointerUp(track(), { clientX: x(4) });
      expect(onChange).not.toHaveBeenCalled();
      unmount();
    }
  });

  it("ignores a secondary mouse button and a second finger", () => {
    const onChange = jest.fn();
    render(<Harness onChange={onChange} />);
    sizeTrack();
    fireEvent.pointerDown(cell(2), { clientX: x(2), button: 2 });
    fireEvent.pointerUp(track(), { clientX: x(2), button: 2 });
    fireEvent.pointerDown(cell(2), {
      clientX: x(2),
      isPrimary: false,
      pointerType: "touch",
    });
    fireEvent.pointerUp(track(), {
      clientX: x(2),
      isPrimary: false,
      pointerType: "touch",
    });
    expect(onChange).not.toHaveBeenCalled();
  });

  it("does not call onValueChange when nothing changes", () => {
    const onChange = jest.fn();
    render(
      <Harness
        initial={[{ start: 60, end: 120, kind: "focus" }]}
        onChange={onChange}
      />,
    );
    sizeTrack();
    fireEvent.pointerDown(cell(2), { clientX: x(2) });
    fireEvent.pointerUp(track(), { clientX: x(3) });
    expect(onChange).not.toHaveBeenCalled();
  });

  it("leaves a period that is off the grid alone outside the painted blocks", () => {
    const onChange = jest.fn();
    render(
      <Harness
        initial={[{ start: 370, end: 700, kind: "meeting" }]}
        onChange={onChange}
      />,
    );
    sizeTrack();
    fireEvent.pointerDown(cell(1), { clientX: x(1) });
    fireEvent.pointerUp(track(), { clientX: x(1) });
    expect(onChange).toHaveBeenCalledWith([
      { start: 30, end: 60, kind: "focus" },
      { start: 370, end: 700, kind: "meeting" },
    ]);
  });
});

describe("DayStrip keyboard", () => {
  it("has one tab stop and moves with the arrows, Home, End and Page keys", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    expect(track().querySelectorAll('[tabindex="0"]')).toHaveLength(1);
    cell(0).focus();
    await user.keyboard("{ArrowRight}{ArrowRight}");
    expect(cell(2)).toHaveFocus();
    expect(cell(2)).toHaveAttribute("tabindex", "0");
    await user.keyboard("{ArrowLeft}");
    expect(cell(1)).toHaveFocus();
    await user.keyboard("{End}");
    expect(cell(47)).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(cell(47)).toHaveFocus();
    await user.keyboard("{Home}");
    expect(cell(0)).toHaveFocus();
    await user.keyboard("{PageDown}");
    expect(cell(2)).toHaveFocus();
    await user.keyboard("{PageUp}");
    expect(cell(0)).toHaveFocus();
  });

  it("paints the focused block with Space and Enter", async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    render(<Harness onChange={onChange} />);
    cell(0).focus();
    await user.keyboard(
      "{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}",
    );
    await user.keyboard(" ");
    expect(onChange).toHaveBeenLastCalledWith([
      { start: 180, end: 210, kind: "focus" },
    ]);
    await user.keyboard("{ArrowRight}{Enter}");
    expect(onChange).toHaveBeenLastCalledWith([
      { start: 180, end: 240, kind: "focus" },
    ]);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Painted 03:30 to 04:00, Focus",
    );
  });

  it("extends a range with Shift+arrows, paints it, and Escape collapses it", async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    render(<Harness onChange={onChange} />);
    cell(4).focus();
    await user.keyboard("{Shift>}{ArrowRight}{ArrowRight}{/Shift}");
    expect(
      Array.from(track().querySelectorAll('[aria-selected="true"]')).map((n) =>
        n.getAttribute("data-index"),
      ),
    ).toEqual(["4", "5", "6"]);
    await user.keyboard("{Escape}");
    expect(track().querySelectorAll('[aria-selected="true"]')).toHaveLength(0);
    await user.keyboard("{Shift>}{ArrowLeft}{/Shift}");
    await user.keyboard(" ");
    expect(onChange).toHaveBeenCalledWith([
      { start: 150, end: 210, kind: "focus" },
    ]);
  });

  it("keeps a tab stop when the block size grows", () => {
    const { rerender } = render(<DayStrip kinds={kinds} label="d" value={[]} brush="focus" />);
    cell(47).focus();
    rerender(<DayStrip kinds={kinds} label="d" value={[]} brush="focus" blockMinutes={60} />);
    expect(track().querySelectorAll('[tabindex="0"]')).toHaveLength(1);
  });

  it("ignores keys during a drag and stops them scrolling the page", async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    render(
      <DayStrip kinds={kinds} label="d" value={[]} brush="focus" onValueChange={onChange} />
    );
    sizeTrack();
    fireEvent.pointerDown(cell(2), { clientX: x(2) });
    expect(fireEvent.keyDown(cell(2), { key: " " })).toBe(false);
    expect(fireEvent.keyDown(cell(2), { key: "ArrowDown" })).toBe(false);
    await user.keyboard("{Enter}");
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.pointerUp(track(), { clientX: x(2) });
    expect(onChange).not.toHaveBeenCalled();
  });

  it("clamps the range anchor when the block size shrinks and grows back", async () => {
    const user = userEvent.setup();
    const props = { kinds, label: "d", value: [], brush: "focus" } as const;
    const { rerender } = render(<DayStrip {...props} />);
    await user.click(cell(40));
    await user.keyboard("{Shift>}{ArrowLeft}{/Shift}");
    rerender(<DayStrip {...props} blockMinutes={60} />);
    rerender(<DayStrip {...props} blockMinutes={30} />);
    expect(track().querySelectorAll('[aria-selected="true"]').length).toBeLessThanOrEqual(1);
  });

  it("names the grid, and says it can select a range", () => {
    render(<DayStrip kinds={kinds} label="Monday" value={[]} />);
    expect(screen.getByRole("grid", { name: "Monday" })).toHaveAttribute("aria-multiselectable", "true");
  });

  it("keeps a range when focus leaves, so a kind can be picked next", async () => {
    const user = userEvent.setup();
    render(
      <>
        <button>other</button>
        <Harness brush={null} />
      </>
    );
    await user.click(cell(4));
    await user.keyboard("{Shift>}{ArrowRight}{/Shift}");
    await user.click(screen.getByText("other"));
    expect(track().querySelectorAll('[aria-selected="true"]')).toHaveLength(2);
  });

  it("drops a range when a pointer press lands with no brush", async () => {
    const user = userEvent.setup();
    render(<Harness brush={null} />);
    cell(4).focus();
    await user.keyboard("{Shift>}{ArrowRight}{ArrowRight}{/Shift}");
    expect(track().querySelectorAll('[aria-selected="true"]')).toHaveLength(3);
    fireEvent.pointerDown(cell(20), { clientX: 0 });
    expect(track().querySelectorAll('[aria-selected="true"]')).toHaveLength(0);
  });

  it("does not announce a paint that changed nothing", async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    render(<Harness initial={[{ start: 0, end: 30, kind: "focus" }]} onChange={onChange} />);
    cell(0).focus();
    await user.keyboard("{Enter}");
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("");
  });

  it("lets Escape through when there is no range", () => {
    const outer = jest.fn();
    render(
      <div onKeyDown={outer}>
        <Harness />
      </div>,
    );
    cell(0).focus();
    fireEvent.keyDown(cell(0), { key: "Escape" });
    expect(outer).toHaveBeenCalled();
  });

  it("clears with Delete and Backspace", async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    render(
      <Harness
        initial={[{ start: 0, end: 90, kind: "focus" }]}
        onChange={onChange}
      />,
    );
    cell(1).focus();
    await user.keyboard("{Delete}");
    expect(onChange).toHaveBeenLastCalledWith([
      { start: 0, end: 30, kind: "focus" },
      { start: 60, end: 90, kind: "focus" },
    ]);
    await user.keyboard("{ArrowLeft}{Backspace}");
    expect(onChange).toHaveBeenLastCalledWith([
      { start: 60, end: 90, kind: "focus" },
    ]);
  });

  it("says so when no kind is picked", async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    render(<Harness brush={null} onChange={onChange} />);
    cell(0).focus();
    await user.keyboard(" ");
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("Pick a kind first.");
  });

  it("read only: blocks focus and are announced, but nothing paints", async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    render(<Harness readOnly onChange={onChange} />);
    expect(track()).toHaveAttribute("aria-readonly", "true");
    cell(0).focus();
    expect(cell(0)).toHaveFocus();
    await user.keyboard("{ArrowRight} {Delete}");
    expect(cell(1)).toHaveFocus();
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("read only");
  });

  it("disabled: blocks are not focusable", () => {
    render(<Harness disabled />);
    expect(track()).toHaveAttribute("aria-disabled", "true");
    expect(track().querySelectorAll("[tabindex]")).toHaveLength(0);
  });
});

describe("DayStripLegend", () => {
  it("is a radio group of the kinds, and picking one reports it", async () => {
    const user = userEvent.setup();
    const onValueChange = jest.fn();
    render(
      <DayStripLegend
        kinds={kinds}
        value="focus"
        onValueChange={onValueChange}
      />,
    );
    const group = screen.getByRole("radiogroup", { name: "Kind to paint" });
    expect(group).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Focus" })).toBeChecked();
    await user.click(screen.getByRole("radio", { name: "Meeting" }));
    expect(onValueChange).toHaveBeenCalledWith("meeting");
  });

  it("starts with nothing picked", () => {
    render(
      <DayStripLegend kinds={kinds} value={null} onValueChange={() => {}} />,
    );
    expect(
      screen
        .getAllByRole("radio")
        .every(
          (r) =>
            !(r as HTMLInputElement).checked &&
            r.getAttribute("aria-checked") === "false",
        ),
    ).toBe(true);
  });
});

describe("DayStrip review fixes", () => {
  it("paints a drag on the value as it is when the pointer is released", () => {
    const onChange = jest.fn();
    const { rerender } = render(
      <DayStrip kinds={kinds} label="d" value={[]} brush="focus" onValueChange={onChange} />
    );
    sizeTrack();
    fireEvent.pointerDown(cell(2), { clientX: x(2) });
    rerender(
      <DayStrip
        kinds={kinds}
        label="d"
        value={[{ start: 600, end: 660, kind: "meeting" }]}
        brush="focus"
        onValueChange={onChange}
      />
    );
    fireEvent.pointerUp(track(), { clientX: x(3) });
    expect(onChange).toHaveBeenCalledWith([
      { start: 60, end: 120, kind: "focus" },
      { start: 600, end: 660, kind: "meeting" },
    ]);
  });

  it("ends a drag when the brush or the block size changes under it", () => {
    for (const change of [{ brush: "meeting" }, { blockMinutes: 60 as const }]) {
      const onChange = jest.fn();
      const props = { kinds, label: "d", value: [], brush: "focus", onValueChange: onChange };
      const { rerender, unmount } = render(<DayStrip {...props} />);
      sizeTrack();
      fireEvent.pointerDown(cell(2), { clientX: x(2) });
      rerender(<DayStrip {...props} {...change} />);
      sizeTrack();
      fireEvent.pointerUp(track(), { clientX: x(3) });
      expect(onChange).not.toHaveBeenCalled();
      unmount();
    }
  });

  it("ends a drag when the strip becomes read only", () => {
    const onChange = jest.fn();
    const props = { kinds, label: "d", value: [], brush: "focus", onValueChange: onChange };
    const { rerender } = render(<DayStrip {...props} />);
    sizeTrack();
    fireEvent.pointerDown(cell(2), { clientX: x(2) });
    rerender(<DayStrip {...props} readOnly />);
    fireEvent.pointerUp(track(), { clientX: x(3) });
    expect(onChange).not.toHaveBeenCalled();
  });

  it("captures the pointer, follows only the pointer that pressed, and announces the paint", () => {
    const onChange = jest.fn();
    render(<Harness onChange={onChange} />);
    sizeTrack();
    const capture = jest.fn();
    track().setPointerCapture = capture;
    fireEvent.pointerDown(cell(2), { clientX: x(2), pointerId: 7 });
    expect(capture).toHaveBeenCalledWith(7);
    fireEvent.pointerMove(track(), { clientX: x(6), pointerId: 9 });
    expect(kindsOf()[5]).toBe("free");
    fireEvent.pointerUp(track(), { clientX: x(3), pointerId: 7 });
    expect(onChange).toHaveBeenCalledWith([{ start: 60, end: 120, kind: "focus" }]);
    expect(screen.getByRole("status")).toHaveTextContent("Painted 01:00 to 02:00, Focus");
  });

  it("can paint only with a brush it can paint with: touch-pan-y while editable", () => {
    const { rerender } = render(<Harness />);
    expect(track().className).toContain("touch-pan-y");
    rerender(<Harness readOnly />);
    expect(track().className).not.toContain("touch-pan-y");
  });

  it("ignores keys held with Ctrl, Alt or Meta", () => {
    const onChange = jest.fn();
    render(<Harness onChange={onChange} />);
    cell(0).focus();
    for (const mod of ["ctrlKey", "altKey", "metaKey"]) {
      fireEvent.keyDown(cell(0), { key: " ", [mod]: true });
      fireEvent.keyDown(cell(0), { key: "ArrowRight", [mod]: true });
    }
    expect(onChange).not.toHaveBeenCalled();
    expect(cell(0)).toHaveFocus();
  });

  it("keeps Escape from reaching the page when it collapses a range or cancels a drag", async () => {
    const user = userEvent.setup();
    const outer = jest.fn();
    render(
      <div onKeyDown={outer}>
        <Harness />
      </div>
    );
    sizeTrack();
    cell(4).focus();
    await user.keyboard("{Shift>}{ArrowRight}{/Shift}");
    outer.mockClear();
    await user.keyboard("{Escape}");
    expect(outer).not.toHaveBeenCalled();
    const onDocument = jest.fn();
    document.addEventListener("keydown", onDocument);
    fireEvent.pointerDown(cell(2), { clientX: x(2) });
    fireEvent.keyDown(cell(2), { key: "Escape" });
    document.removeEventListener("keydown", onDocument);
    expect(onDocument).not.toHaveBeenCalled();
  });

  it("gives labels the minutes, and the ruler a way to write hours", () => {
    render(
      <DayStrip
        kinds={kinds}
        label="d"
        value={[]}
        labels={{ block: ({ startMinutes, endMinutes, kind }) => `${startMinutes}-${endMinutes} ${kind}` }}
      />
    );
    expect(cell(1)).toHaveAccessibleName("30-60 Free");
    const { container } = render(<DayStripHours hourLabel={(h) => `${h}h`} step={6} />);
    expect(container.textContent).toBe("0h6h12h18h");
  });

  it("disables every radio of the legend when disabled", () => {
    render(<DayStripLegend kinds={kinds} value="focus" onValueChange={() => {}} disabled />);
    for (const radio of screen.getAllByRole("radio")) expect(radio).toBeDisabled();
  });

  it("does not repeat a colour among the first kinds' default tones", () => {
    const many: DayStripKind[] = ["a", "b", "c", "d", "e", "f"].map((id) => ({ id, label: id }));
    render(<DayStripLegend kinds={many} value={null} onValueChange={() => {}} />);
    const tones = Array.from(document.querySelectorAll('[data-slot="day-strip-swatch"]')).map(
      (n) => n.className.match(/bg-[a-z0-9-]+/)?.[0]
    );
    expect(new Set(tones.slice(0, 6)).size).toBe(6);
    expect(tones).not.toContain("bg-warning");
    expect(tones).not.toContain("bg-chart-5");
  });
});

describe("DayStrip follow-ups", () => {
  it("shows an empty period over a period as a gap", () => {
    render(
      <DayStrip
        kinds={kinds}
        label="d"
        value={[
          { start: 0, end: 1440, kind: "focus" },
          { start: 600, end: 720, kind: "free" },
        ]}
      />,
    );
    expect(cell(19)).toHaveAttribute("data-kind", "focus");
    expect(cell(20)).toHaveAttribute("data-kind", "free");
    expect(cell(23)).toHaveAttribute("data-kind", "free");
    expect(cell(24)).toHaveAttribute("data-kind", "focus");
  });

  it("numbers the hour labels with hourLabel", () => {
    render(
      <DayStrip
        kinds={kinds}
        label="d"
        value={[]}
        showHours
        hourLabel={(hour) => `h${hour}`}
      />,
    );
    expect(screen.getByText("h0")).toBeInTheDocument();
    expect(screen.getByText("h23")).toBeInTheDocument();
    expect(screen.queryByText("00")).not.toBeInTheDocument();
  });

  it("gives six kinds default tones and none of them is the error colour", () => {
    const many: DayStripKind[] = ["a", "b", "c", "d", "e", "f"].map((id) => ({
      id,
      label: id,
    }));
    render(<DayStripLegend kinds={many} value={null} onValueChange={() => {}} />);
    expect(document.querySelector(".bg-destructive")).toBeNull();
  });

  it("shows a period that runs past midnight to the end and reports minutes in painted", async () => {
    const painted = jest.fn(
      ({ startMinutes, endMinutes }: { startMinutes: number; endMinutes: number }) =>
        `${startMinutes}-${endMinutes}`,
    );
    const user = userEvent.setup();
    render(
      <Harness
        initial={[{ start: 1380, end: 2000, kind: "meeting" }]}
        labels={{ painted }}
      />,
    );
    expect(cell(47)).toHaveAttribute("data-kind", "meeting");
    cell(5).focus();
    await user.keyboard(" ");
    expect(painted).toHaveBeenCalledWith(
      expect.objectContaining({ startMinutes: 150, endMinutes: 180, kind: "Focus" }),
    );
    expect(screen.getByText("150-180")).toBeInTheDocument();
  });

  it("reports the minutes of a dragged range in painted", () => {
    const painted = ({
      startMinutes,
      endMinutes,
    }: {
      startMinutes: number;
      endMinutes: number;
    }) => `${startMinutes}-${endMinutes}`;
    render(<Harness labels={{ painted }} />);
    sizeTrack();
    fireEvent.pointerDown(track(), { clientX: x(10), pointerId: 1, buttons: 1 });
    fireEvent.pointerMove(track(), { clientX: x(14), pointerId: 1, buttons: 1 });
    fireEvent.pointerUp(track(), { clientX: x(14), pointerId: 1 });
    expect(screen.getByText("300-450")).toBeInTheDocument();
  });

  it("shows the paint cursor and touch handling only when it can paint", () => {
    const { rerender } = render(
      <DayStrip kinds={kinds} label="d" value={[]} brush="focus" />,
    );
    expect(track()).not.toHaveClass("cursor-crosshair");
    expect(track()).not.toHaveClass("touch-pan-y");
    rerender(
      <DayStrip
        kinds={kinds}
        label="d"
        value={[]}
        brush="focus"
        onValueChange={() => {}}
      />,
    );
    expect(track()).toHaveClass("cursor-crosshair", "touch-pan-y");
  });

  it("does not draw a drag when nobody listens", () => {
    render(<DayStrip kinds={kinds} label="d" value={[]} brush="focus" />);
    sizeTrack();
    fireEvent.pointerDown(track(), { clientX: x(10), pointerId: 1, buttons: 1 });
    fireEvent.pointerMove(track(), { clientX: x(14), pointerId: 1, buttons: 1 });
    expect(cell(12)).toHaveAttribute("data-kind", "free");
  });

  it("gives the first default kinds the pinned tones in order", () => {
    const six: DayStripKind[] = ["a", "b", "c", "d", "e", "f"].map((id) => ({ id, label: id }));
    render(<DayStripLegend kinds={six} value={null} onValueChange={() => {}} />);
    const tones = Array.from(document.querySelectorAll("[data-slot='day-strip-swatch']"))
      .map((n) => /bg-(chart-\d|primary|info)\b/.exec(n.className)?.[1])
      .filter(Boolean);
    expect(tones.slice(0, 6)).toEqual(["chart-4", "primary", "chart-3", "chart-2", "info", "chart-1"]);
  });

  it("draws a drag over existing periods and joins them on release", () => {
    const onChange = jest.fn();
    render(
      <Harness
        initial={[
          { start: 420, end: 510, kind: "meeting" },
          { start: 600, end: 660, kind: "meeting" },
        ]}
        onChange={onChange}
        brush="focus"
      />,
    );
    sizeTrack();
    fireEvent.pointerDown(track(), { clientX: x(10), pointerId: 1, buttons: 1 });
    fireEvent.pointerMove(track(), { clientX: x(14), pointerId: 1, buttons: 1 });
    expect(cell(13)).toHaveAttribute("data-kind", "focus");
    expect(cell(14)).toHaveAttribute("data-kind", "focus");
    // Outside the range, the existing periods stay while the drag is drawn.
    expect(cell(15)).toHaveAttribute("data-kind", "meeting");
    expect(cell(20)).toHaveAttribute("data-kind", "meeting");
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.pointerUp(track(), { clientX: x(14), pointerId: 1 });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0]![0]).toEqual([
      { start: 300, end: 450, kind: "focus" },
      { start: 450, end: 510, kind: "meeting" },
      { start: 600, end: 660, kind: "meeting" },
    ]);
  });

  it("does not paint a disabled strip with the keyboard", () => {
    const onChange = jest.fn();
    render(<Harness disabled onChange={onChange} />);
    fireEvent.keyDown(cell(0), { key: " " });
    expect(onChange).not.toHaveBeenCalled();
  });

  it("announces nothing when nobody listens", async () => {
    const user = userEvent.setup();
    render(<DayStrip kinds={kinds} label="d" value={[]} brush="focus" />);
    cell(0).focus();
    await user.keyboard(" ");
    expect(screen.queryByText(/Painted/)).not.toBeInTheDocument();
  });

  it("announces nothing for a drag when nobody listens", () => {
    render(<DayStrip kinds={kinds} label="d" value={[]} brush="focus" />);
    sizeTrack();
    fireEvent.pointerDown(track(), { clientX: x(10), pointerId: 1, buttons: 1 });
    fireEvent.pointerMove(track(), { clientX: x(14), pointerId: 1, buttons: 1 });
    fireEvent.pointerUp(track(), { clientX: x(14), pointerId: 1 });
    expect(screen.queryByText(/Painted/)).not.toBeInTheDocument();
  });

  it("gives the first five default kinds tones other than the error colour and the orange", () => {
    const five: DayStripKind[] = ["a", "b", "c", "d", "e"].map((id) => ({ id, label: id }));
    render(<DayStripLegend kinds={five} value={null} onValueChange={() => {}} />);
    expect(document.querySelector(".bg-destructive")).toBeNull();
    expect(document.querySelector(".bg-chart-1")).toBeNull();
  });
});
