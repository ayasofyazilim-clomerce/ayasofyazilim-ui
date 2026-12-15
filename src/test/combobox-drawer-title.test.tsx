import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Combobox } from "../custom/combobox";

jest.mock("../hooks/use-media-query", () => ({
  useMediaQuery: () => false,
}));

type Model = { id: string; name: string };

const models: Model[] = [
  { id: "gpt-4o", name: "GPT-4o" },
  { id: "claude", name: "Claude" },
];

function renderCombobox(
  props: Partial<React.ComponentProps<typeof Combobox<Model>>> = {}
) {
  render(
    <Combobox<Model>
      list={models}
      selectIdentifier="id"
      selectLabel="name"
      onValueChange={jest.fn()}
      {...props}
    />
  );
}

describe("Combobox drawer (narrow screens)", () => {
  let errorSpy: jest.SpyInstance;
  let warnSpy: jest.SpyInstance;

  beforeAll(() => {
    // vaul reads window.matchMedia, which jsdom does not implement.
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
        onchange: null,
      }),
    });
  });

  beforeEach(() => {
    errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    errorSpy.mockRestore();
    warnSpy.mockRestore();
  });

  function accessibilityLogs() {
    return [...errorSpy.mock.calls, ...warnSpy.mock.calls]
      .map((call) => String(call[0]))
      .filter((message) => /DialogTitle|Description/.test(message));
  }

  it("names the dialog with the field label", async () => {
    renderCombobox({ label: "Model" });
    await userEvent.click(
      screen.getByRole("button", { name: /please select/i })
    );
    expect(
      await screen.findByRole("dialog", { name: "Model" })
    ).toBeInTheDocument();
    expect(accessibilityLogs()).toEqual([]);
  });

  it("falls back to the search placeholder when there is no label", async () => {
    renderCombobox({ searchPlaceholder: "Find a model" });
    await userEvent.click(
      screen.getByRole("button", { name: /please select/i })
    );
    expect(
      await screen.findByRole("dialog", { name: "Find a model" })
    ).toBeInTheDocument();
    expect(accessibilityLogs()).toEqual([]);
  });
});
