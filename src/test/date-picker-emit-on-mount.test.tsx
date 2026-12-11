import { StrictMode, type ReactNode } from "react";
import { act, render, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DatePicker } from "../custom/date-picker";

const segment = (container: HTMLElement, type: string) =>
  container.querySelector<HTMLElement>(
    `[role="spinbutton"][data-type="${type}"]`
  );

describe.each([false, true])(
  "DatePicker with emitOnMount={false} (StrictMode: %s)",
  (strict) => {
    const wrap = (node: ReactNode) =>
      strict ? <StrictMode>{node}</StrictMode> : node;

    it("reports nothing on mount, with or without a time", async () => {
      const onChange = jest.fn();
      const onCalendarDateChange = jest.fn();
      render(
        wrap(
          <>
            <DatePicker
              id="at"
              useTime
              emitOnMount={false}
              defaultValue={new Date(2026, 11, 9, 10, 30)}
              onChange={onChange}
            />
            <DatePicker
              id="due"
              emitOnMount={false}
              defaultValue={new Date(2026, 11, 9)}
              onCalendarDateChange={onCalendarDateChange}
            />
          </>
        )
      );
      await act(async () => undefined);

      expect(onChange).not.toHaveBeenCalled();
      expect(onCalendarDateChange).not.toHaveBeenCalled();
    });

    it("still reports the user's change", async () => {
      const user = userEvent.setup();
      const onCalendarDateChange = jest.fn();
      const { container } = render(
        wrap(
          <DatePicker
            id="due"
            emitOnMount={false}
            defaultValue={new Date(2026, 11, 9)}
            onCalendarDateChange={onCalendarDateChange}
          />
        )
      );
      await waitFor(() => expect(segment(container, "day")).toBeTruthy());
      await user.click(segment(container, "day")!);
      await user.keyboard("{ArrowUp}");

      expect(onCalendarDateChange).toHaveBeenLastCalledWith("2026-12-10");
    });
  }
);
