import * as React from "react";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { InlineColorPicker } from "../aria/inline-color-picker";

beforeAll(() => {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => undefined;
  Element.prototype.releasePointerCapture = () => undefined;
});

async function typeHex(text: string) {
  const user = userEvent.setup();
  const field = screen.getByRole("textbox", { name: "Hex" });
  await user.clear(field);
  await user.type(field, text);
  await user.tab();
  return field;
}

function Controlled({ start }: { start: string }) {
  const [value, setValue] = React.useState(start);
  return <InlineColorPicker value={value} onChange={setValue} />;
}

describe("InlineColorPicker", () => {
  it("labels the group, the area, the hue slider and the hex field in English", () => {
    render(<InlineColorPicker value="#14213d" onChange={() => undefined} />);
    expect(screen.getByRole("group", { name: "Colour" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Hex" })).toBeInTheDocument();
    expect(screen.getByTestId("color-picker-area")).toBeInTheDocument();
    expect(screen.getByTestId("color-picker-hue")).toBeInTheDocument();
    expect(screen.getByTestId("color-picker-hex")).toBeInTheDocument();
  });

  it("typing a hex and leaving the field emits it in lower case", async () => {
    const onChange = jest.fn();
    render(<InlineColorPicker value="#14213d" onChange={onChange} />);
    await typeHex("#FF0000");
    expect(onChange).toHaveBeenCalledWith("#ff0000");
  });

  it("an incomplete hex emits nothing and shows the colour again", async () => {
    const onChange = jest.fn();
    render(<InlineColorPicker value="#14213d" onChange={onChange} />);
    const field = await typeHex("#12");
    expect(onChange).not.toHaveBeenCalled();
    expect((field as HTMLInputElement).value).toMatch(/^#14213d$/i);
  });

  it("the hue slider moves with PageUp", async () => {
    const onChange = jest.fn();
    render(<InlineColorPicker value="#ff0000" onChange={onChange} />);
    const slider = within(screen.getByTestId("color-picker-hue")).getByRole(
      "slider",
    );
    const user = userEvent.setup();
    act(() => slider.focus());
    await user.keyboard("{PageUp}");
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0]).not.toBe("#ff0000");
  });

  it("a 4-digit hex is expanded and its alpha dropped", async () => {
    const onChange = jest.fn();
    render(<InlineColorPicker value="#14213d" onChange={onChange} />);
    await typeHex("#1234");
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("#112233");
  });

  it("emits nothing when the hex doesn't change", async () => {
    const onChange = jest.fn();
    render(<InlineColorPicker value="#14213d" onChange={onChange} />);
    await typeHex("#14213D");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("emits nothing when a change keeps the same hex", async () => {
    const onChange = jest.fn();
    render(<InlineColorPicker value="#000000" onChange={onChange} />);
    const slider = within(screen.getByTestId("color-picker-hue")).getByRole(
      "slider",
    );
    const user = userEvent.setup();
    act(() => slider.focus());
    await user.keyboard("{PageUp}");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("keeps the hue when the colour passes through black", async () => {
    render(<Controlled start="#14213d" />);
    const area = screen.getByTestId("color-picker-area");
    // The area renders one range input; PageDown lowers the brightness (y channel).
    const areaInput = within(area).getByRole("slider");
    act(() => areaInput.focus());
    const user = userEvent.setup();
    for (let i = 0; i < 30; i++) {
      await user.keyboard("{PageDown}");
      if ((screen.getByTestId("color-picker-hex") as HTMLInputElement).value === "#000000") break;
    }
    expect(screen.getByTestId("color-picker-hex")).toHaveValue("#000000");
    const hue = within(screen.getByTestId("color-picker-hue")).getByRole("slider");
    expect(Number((hue as HTMLInputElement).value)).toBeGreaterThan(200);
  });

  it("shows labels passed in", () => {
    render(
      <InlineColorPicker
        value="#14213d"
        onChange={() => undefined}
        labels={{ label: "Renk", area: "Alan", hue: "Ton", hex: "Onaltılık" }}
      />,
    );
    expect(screen.getByRole("group", { name: "Renk" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Onaltılık" })).toBeInTheDocument();
    expect(screen.getByText("Renk")).toBeInTheDocument();
    expect(
      within(screen.getByTestId("color-picker-hue")).getByRole("slider", {
        name: /Ton/,
      }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId("color-picker-area")).getByRole("slider", {
        name: /Alan/,
      }),
    ).toBeInTheDocument();
  });

  it("prefixes the test ids with testIdPrefix", () => {
    render(
      <InlineColorPicker
        value="#14213d"
        onChange={() => undefined}
        testIdPrefix="brand"
      />,
    );
    expect(screen.getByTestId("brand-area")).toBeInTheDocument();
    expect(screen.getByTestId("brand-hue")).toBeInTheDocument();
    expect(screen.getByTestId("brand-hex")).toBeInTheDocument();
    expect(screen.queryByTestId("color-picker-area")).toBeNull();
  });
});
