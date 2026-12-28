import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { z } from "zod";
import { FilterValueEditor } from "../custom/master-data-grid/components/filters/filter-value-editor";
import { ServerFilterBar } from "../custom/master-data-grid/components/filters/server-filter-bar";
import type { ServerFilterConfig } from "../custom/master-data-grid/types";

// A date chip applied every date the box passed through while the user typed:
// the first digit of the year applied the year 2 and closed the editor.

const push = jest.fn();
let search = new URLSearchParams();

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: (...args: unknown[]) => push(...args) }),
  usePathname: () => "/orders",
  useSearchParams: () => search,
}));

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    addListener: jest.fn(),
    removeListener: jest.fn(),
    dispatchEvent: jest.fn(),
  })) as unknown as typeof window.matchMedia;
});

beforeEach(() => {
  push.mockClear();
  search = new URLSearchParams();
});

const due: ServerFilterConfig = {
  type: "date",
  key: "due",
  label: "Due",
  placeholder: "Any",
};
const status: ServerFilterConfig = {
  type: "string",
  key: "status",
  label: "Status",
  placeholder: "Any",
};

const tags: ServerFilterConfig = {
  type: "string-array",
  key: "tags",
  label: "Tags",
  placeholder: "Any",
  validator: z.array(z.string().max(5, "Too long")),
};

function bar(filter: ServerFilterConfig = due) {
  return (
    <>
      <ServerFilterBar
        config={{
          localization: { locale: "en-GB", timeZone: "UTC", lang: "en" },
          schema: { type: "object", properties: { name: { type: "string" } } },
          serverFilters: [filter, status, tags],
        }}
      />
      <button type="button">Outside</button>
    </>
  );
}

const chip = () => screen.queryByTestId("server-filter-chip-due");
const editor = () => screen.queryByTestId("due_calendar_input_1");
const part = (type: string) =>
  editor()!.querySelector<HTMLElement>(`[data-type="${type}"]`)!;
const box = () =>
  ["day", "month", "year"].map((type) => part(type).textContent).join("/");
const pushed = () =>
  push.mock.calls.map(([url]) =>
    new URLSearchParams(String(url).split("?")[1]).get("due")
  );

/** Opens the chip's editor, with the focus on the day. */
async function open(
  applied?: string,
  { filter, strict }: { filter?: ServerFilterConfig; strict?: boolean } = {}
) {
  if (applied) search = new URLSearchParams({ due: applied });
  const isApplied = search.has("due");
  const user = userEvent.setup();
  const { rerender } = render(
    strict ? <StrictMode>{bar(filter)}</StrictMode> : bar(filter)
  );
  navigate = (query) => {
    search = new URLSearchParams(query);
    rerender(bar(filter));
  };
  if (isApplied) {
    await user.click(chip()!);
  } else {
    await user.click(screen.getByTestId("server-filter-add"));
    await user.click(screen.getByTestId("server-filter-option-due"));
  }
  // The picker is lazy-loaded; allow for a slow first load.
  await act(async () => {
    await screen.findByTestId("due_calendar_input_1", {}, { timeout: 30000 });
  });
  await user.click(part("day"));
  return user;
}

/** The address changes from outside: Back, a link. */
let navigate: (query: Record<string, string>) => void;

const emptyBox = async (user: ReturnType<typeof userEvent.setup>) => {
  for (const type of ["year", "month", "day"]) {
    await user.click(part(type));
    await user.keyboard("{Backspace}{Backspace}{Backspace}{Backspace}");
  }
};

/**
 * A click that the open editor did not see as one outside of it, as often in a
 * browser: Radix then gives the focus back to its chip, in a timer.
 */
const clickUnseen = async (testId: string) => {
  fireEvent.click(screen.getByTestId(testId));
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
};

const clickOutside = async (user: ReturnType<typeof userEvent.setup>) => {
  // The first press outside a date part only takes the focus out of it.
  await user.click(screen.getByText("Outside", { ignore: "[hidden]" }));
  if (editor()) await user.click(screen.getByText("Outside"));
};

const DEC_15 = "2026-12-15T00:00:00.000Z";
const DEC_31 = "2026-12-31T00:00:00.000Z";

describe("typing in a date chip", () => {
  it.each([false, true])(
    "keeps the editor open to the last digit and applies once on Enter (StrictMode %s)",
    async (strict) => {
      const user = await open(undefined, { strict });
      await user.keyboard("31122026");
      expect(box()).toBe("31/12/2026");
      expect(push).not.toHaveBeenCalled();
      await user.keyboard("{Enter}");
      expect(pushed()).toEqual([DEC_31]);
      expect(editor()).toBeNull();
    },
    60000
  );

  it("applies a typed date once when the editor closes", async () => {
    const user = await open();
    await user.keyboard("31122026");
    await clickOutside(user);
    expect(pushed()).toEqual([DEC_31]);
    expect(editor()).toBeNull();
  }, 60000);

  it("can type over the day of an applied date", async () => {
    const user = await open(DEC_15);
    await user.keyboard("31");
    expect(push).not.toHaveBeenCalled();
    await clickOutside(user);
    expect(pushed()).toEqual([DEC_31]);
  }, 60000);

  it("applies an arrow key's date on Enter, not at once", async () => {
    const user = await open(DEC_15);
    await user.keyboard("{ArrowUp}{ArrowUp}");
    expect(push).not.toHaveBeenCalled();
    await user.keyboard("{Enter}");
    expect(pushed()).toEqual(["2026-12-17T00:00:00.000Z"]);
  }, 60000);

  it.each([
    ["a missing day", "{Backspace}{Backspace}"],
    ["a year that is still being typed", "3112202"],
  ])(
    "does not apply %s and keeps the applied date",
    async (_, keys) => {
      const user = await open(DEC_31);
      await user.keyboard(keys);
      await user.keyboard("{Enter}");
      expect(editor()).not.toBeNull();
      await clickOutside(user);
      expect(push).not.toHaveBeenCalled();
      expect(screen.getByRole("alert")).toBeInTheDocument();
      await user.keyboard("{Escape}");
      expect(editor()).toBeNull();
      expect(chip()).toHaveTextContent("31/12/2026");
    },
    60000
  );

  it("stays open with a new date that is half typed, and Escape drops it", async () => {
    const user = await open();
    await user.keyboard("3112");
    expect(screen.queryByRole("alert")).toBeNull();
    await clickOutside(user);
    expect(screen.getByRole("alert")).toHaveTextContent("Enter the whole date.");
    expect(box()).toBe("31/12/yyyy");
    expect(push).not.toHaveBeenCalled();
    await user.keyboard("{Escape}");
    expect(chip()).toBeNull();
  }, 60000);

  it("says on Enter what is missing, and goes there", async () => {
    const user = await open(DEC_15);
    await user.click(part("year"));
    await user.keyboard("{Backspace}{Backspace}{Backspace}{Backspace}");
    await user.click(part("day"));
    await user.keyboard("{Enter}");
    const text = screen.getByRole("alert");
    expect(text).toHaveTextContent("Enter the whole date.");
    expect(part("year")).toHaveFocus();
    expect(part("year")).toHaveAttribute("aria-invalid", "true");
    expect(part("year").getAttribute("aria-describedby")).toContain(text.id);
    await user.keyboard("202");
    expect(screen.getByRole("alert")).toBe(text);
    await user.keyboard("7");
    expect(screen.queryByRole("alert")).toBeNull();
    await user.keyboard("{Enter}");
    expect(pushed()).toEqual(["2027-12-15T00:00:00.000Z"]);
  }, 60000);

  it("applies a date whose missing part is typed again as it was", async () => {
    const user = await open("2026-07-15T00:00:00.000Z");
    await user.keyboard("16");
    await user.click(part("month"));
    await user.keyboard("{Backspace}");
    expect(part("month").textContent).toBe("mm");
    await user.keyboard("7");
    expect(box()).toBe("16/07/2026");
    await user.keyboard("{Enter}");
    expect(pushed()).toEqual(["2026-07-16T00:00:00.000Z"]);
  }, 60000);

  it("applies the day the picker made of 31 February", async () => {
    const user = await open("2026-02-10T00:00:00.000Z");
    await user.keyboard("31");
    expect(box()).toBe("31/02/2026");
    await user.keyboard("{Enter}");
    expect(push).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "31/02/2026 is not a date. Enter another day."
    );
    await act(async () => (document.activeElement as HTMLElement).blur());
    expect(box()).toBe("28/02/2026");
    expect(screen.queryByRole("alert")).toBeNull();
    await clickOutside(user);
    expect(pushed()).toEqual(["2026-02-28T00:00:00.000Z"]);
  }, 60000);

  it("removes the filter when the box is emptied", async () => {
    const user = await open(DEC_31);
    await emptyBox(user);
    expect(push).not.toHaveBeenCalled();
    await clickOutside(user);
    expect(pushed()).toEqual([null]);
  }, 60000);

  it("removes the filter when the box is emptied again after a digit", async () => {
    const user = await open(DEC_31);
    await emptyBox(user);
    await user.keyboard("3{Backspace}");
    expect(box()).toBe("dd/mm/yyyy");
    await user.keyboard("{Enter}");
    expect(pushed()).toEqual([null]);
  }, 60000);

  it("closes without a change when the applied day is picked again", async () => {
    const user = await open(DEC_15);
    await user.click(screen.getByTestId("due_calendar_icon"));
    await user.click(
      await screen.findByRole("button", { name: /15 December 2026/ })
    );
    expect(editor()).toBeNull();
    expect(push).not.toHaveBeenCalled();
  }, 60000);

  it("keeps a date that was applied from outside while the box was half typed", async () => {
    const user = await open(DEC_15);
    await user.keyboard("{Backspace}{Backspace}");
    navigate({ due: DEC_31 });
    await clickOutside(user);
    await user.keyboard("{Escape}");
    expect(push).not.toHaveBeenCalled();
    expect(chip()).toHaveTextContent("31/12/2026");
  }, 60000);

  it.each(["", "3112"])(
    "keeps a filter that was applied from outside while a new chip held '%s'",
    async (keys) => {
      const user = await open();
      if (keys) await user.keyboard(keys);
      navigate({ due: DEC_31 });
      await clickOutside(user);
      if (keys) await user.keyboard("{Escape}");
      expect(push).not.toHaveBeenCalled();
      expect(chip()).toHaveTextContent("31/12/2026");
    },
    60000
  );

  it("does not open by itself when its filter comes back", async () => {
    const user = await open(DEC_15);
    navigate({});
    await clickOutside(user);
    navigate({ due: DEC_31 });
    expect(chip()).toHaveTextContent("31/12/2026");
    expect(editor()).toBeNull();
    expect(push).not.toHaveBeenCalled();
  }, 60000);

  it("opens another chip from an untouched date, and keeps it open", async () => {
    search = new URLSearchParams({ due: DEC_15, status: "open" });
    const user = userEvent.setup();
    render(bar());
    await user.click(chip()!);
    await screen.findByTestId("due_calendar_input_1", {}, { timeout: 30000 });
    await clickUnseen("server-filter-chip-status");
    expect(document.querySelector("input#status")).not.toBeNull();
  }, 60000);

  it("leaves without applying on Escape", async () => {
    const user = await open(DEC_15);
    await user.keyboard("31{Escape}");
    expect(push).not.toHaveBeenCalled();
    expect(editor()).toBeNull();
    expect(chip()).toHaveTextContent("15/12/2026");
  }, 60000);

  it.each(["server-filter-chip-status", "server-filter-add"])(
    "keeps an unfinished date in view when %s is clicked",
    async (testId) => {
      search = new URLSearchParams({ status: "open" });
      const user = await open();
      await user.keyboard("3112202");
      await clickUnseen(testId);
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Enter the whole date."
      );
      expect(document.querySelector("input#status")).toBeNull();
      expect(document.querySelector("[cmdk-root]")).toBeNull();
      expect(push).not.toHaveBeenCalled();
    },
    60000
  );

  it("removes the filter once with its X while the date is unfinished", async () => {
    const user = await open(DEC_31);
    await user.keyboard("{Backspace}{Backspace}");
    fireEvent.click(screen.getByTestId("server-filter-remove-due"));
    expect(pushed()).toEqual([null]);
  }, 60000);

  it("applies the date and opens the other chip that was clicked", async () => {
    search = new URLSearchParams({ status: "open" });
    const user = await open();
    await user.keyboard("31122026");
    await user.click(screen.getByTestId("server-filter-chip-status"));
    expect(pushed()).toEqual([DEC_31]);
    expect(document.querySelector("input#status")).not.toBeNull();
  }, 60000);

  describe("with a validator", () => {
    const filter = {
      ...due,
      validator: z.string().refine((v) => v < "2026-12-20", "Too late"),
    } as ServerFilterConfig;

    it("stays open with the message, and Escape leaves", async () => {
      const user = await open(DEC_15, { filter });
      await user.keyboard("31{Enter}");
      expect(screen.getByText("Too late")).toBeInTheDocument();
      expect(push).not.toHaveBeenCalled();
      await user.keyboard("{Escape}");
      expect(editor()).toBeNull();
      expect(chip()).toHaveTextContent("15/12/2026");
      expect(push).not.toHaveBeenCalled();
    }, 60000);

    it.each(["server-filter-chip-status", "server-filter-add"])(
      "keeps a refused date in view when %s is clicked",
      async (testId) => {
        search = new URLSearchParams({ due: DEC_15, status: "open" });
        const user = await open(undefined, { filter });
        await user.keyboard("31");
        await user.click(screen.getByTestId(testId));
        expect(await screen.findByText("Too late")).toBeInTheDocument();
        expect(document.querySelector("input#status")).toBeNull();
        expect(document.querySelector("[cmdk-root]")).toBeNull();
        expect(push).not.toHaveBeenCalled();
      },
      60000
    );
  });
});

describe("a refused list of tags", () => {
  it("stays in view when another chip is clicked, and Escape leaves", async () => {
    search = new URLSearchParams({ tags: "a", status: "open" });
    const user = userEvent.setup();
    render(bar());
    await user.click(screen.getByTestId("server-filter-chip-tags"));
    await user.type(document.querySelector("input#tags")!, "too long{Enter}");
    await user.click(screen.getByTestId("server-filter-chip-status"));
    expect(screen.getByText("Too long")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(document.querySelector("input#tags")).toBeNull();
    expect(push).not.toHaveBeenCalled();
  }, 60000);

  it("applies the tags and opens the other chip that was clicked", async () => {
    search = new URLSearchParams({ tags: "a", status: "open" });
    const user = userEvent.setup();
    render(bar());
    await user.click(screen.getByTestId("server-filter-chip-tags"));
    await user.type(document.querySelector("input#tags")!, "b{Enter}");
    await clickUnseen("server-filter-chip-status");
    expect(push).toHaveBeenCalledTimes(1);
    expect(String(push.mock.calls[0][0])).toContain("tags=a&tags=b");
    expect(document.querySelector("input#status")).not.toBeNull();
  }, 60000);

  it("applies the tags and opens the list of filters", async () => {
    search = new URLSearchParams({ tags: "a" });
    const user = userEvent.setup();
    render(bar());
    await user.click(screen.getByTestId("server-filter-chip-tags"));
    await user.type(document.querySelector("input#tags")!, "b{Enter}");
    await clickUnseen("server-filter-add");
    expect(push).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("server-filter-option-due")).toBeInTheDocument();
  }, 60000);
});

describe("FilterValueEditor on its own", () => {
  const calls: unknown[][] = [];
  const editorOf = (value: string | undefined, resetSignal = 0) => (
    <FilterValueEditor
      filter={due}
      value={value}
      locale="en-GB"
      resetSignal={resetSignal}
      onChange={(next) => calls.push(["change", next])}
      onCommit={(next) => calls.push(["commit", next])}
      onDateProblem={(problem) =>
        problem && calls.push(["problem", problem.message])
      }
    />
  );
  async function mount(value: string | undefined) {
    calls.length = 0;
    const user = userEvent.setup();
    const view = render(editorOf(value));
    await screen.findByTestId("due_calendar_input_1", {}, { timeout: 30000 });
    return { user, ...view };
  }

  it("reports a typed date, but commits it on Enter only", async () => {
    const { user, rerender } = await mount(DEC_15);
    await user.click(part("day"));
    await user.keyboard("31");
    expect(calls).toEqual([
      ["change", "2026-12-03T00:00:00.000Z"],
      ["change", DEC_31],
    ]);
    rerender(editorOf(DEC_31));
    await user.keyboard("{Enter}");
    expect(calls.at(-1)).toEqual(["commit", DEC_31]);
  }, 60000);

  it("tells why the date can't be applied", async () => {
    const { user } = await mount(DEC_15);
    await user.click(part("month"));
    await user.keyboard("{Backspace}{Backspace}");
    expect(calls.at(-1)).toEqual(["problem", "Enter the whole date."]);
  }, 60000);

  it("forgets its last date when it is reset", async () => {
    const { user, rerender } = await mount("2026-07-15T00:00:00.000Z");
    await user.click(part("day"));
    await user.keyboard("16");
    await user.click(part("month"));
    await user.keyboard("{Backspace}");
    calls.length = 0;
    rerender(editorOf("2026-07-20T00:00:00.000Z", 1));
    expect(calls).toEqual([]);
    await user.click(part("month"));
    await user.keyboard("{Backspace}7");
    expect(box()).toBe("20/07/2026");
    expect(calls.at(-1)).toEqual(["change", "2026-07-20T00:00:00.000Z"]);
    expect(calls).not.toContainEqual(["change", "2026-07-16T00:00:00.000Z"]);
  }, 60000);
});
