import {
  act,
  createEvent,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Combobox } from "../custom/combobox";

let wide = true;
let coarse = false;

jest.mock("../hooks/use-media-query", () => ({
  useMediaQuery: () => wide,
}));

type Model = { id: string; name: string };

const models: Model[] = [
  { id: "1", name: "Alpha" },
  { id: "2", name: "Beta" },
];

// The stubs below are undone after the file: CSSStyleDeclaration.prototype is
// shared by every test file that runs in the same worker.
const stubbed = (
  [
    [window, "matchMedia"],
    [CSSStyleDeclaration.prototype, "transform"],
    [Element.prototype, "setPointerCapture"],
  ] as const
).map(([target, key]) => ({
  target,
  key,
  original: Object.getOwnPropertyDescriptor(target, key),
}));

afterAll(() => {
  for (const { target, key, original } of stubbed) {
    if (original) Object.defineProperty(target, key, original);
    else delete (target as unknown as Record<string, unknown>)[key];
  }
});

beforeAll(() => {
  // vaul reads window.matchMedia, which jsdom does not implement.
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: coarse && query === "(pointer: coarse)",
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
    }),
  });
  // vaul reads the panel's transform when an item is clicked.
  Object.defineProperty(CSSStyleDeclaration.prototype, "transform", {
    configurable: true,
    get: () => "none",
  });
  Element.prototype.setPointerCapture ??= () => {};
});

beforeEach(() => {
  wide = true;
  coarse = false;
});

function renderCombobox(
  props: Partial<React.ComponentProps<typeof Combobox<Model>>> = {},
) {
  const onValueChange = jest.fn();
  render(
    <Combobox<Model>
      list={models}
      selectIdentifier="id"
      selectLabel="name"
      onValueChange={onValueChange}
      {...props}
    />,
  );
  return onValueChange;
}

const manage = <a href="#manage">Manage list</a>;
const search = () => screen.getByPlaceholderText("Search...");
const trigger = () => screen.getByRole("combobox");

async function open() {
  const user = userEvent.setup();
  await user.click(trigger());
  return user;
}

/** Whether the key's default action is prevented, which stops a link. */
function prevented(element: Element, key: string) {
  const event = createEvent.keyDown(element, { key });
  fireEvent(element, event);
  return event.defaultPrevented;
}

describe("Combobox emptyContent", () => {
  it("replaces the text when nothing matches, outside the list", async () => {
    renderCombobox({ emptyContent: manage, searchResultLabel: "Nothing" });
    const user = await open();
    await user.type(search(), "zzz");

    const link = screen.getByRole("link", { name: "Manage list" });
    expect(link.closest('[role="listbox"]')).toBeNull();
    expect(screen.getByRole("status")).toContainElement(link);
    expect(screen.queryByText("Nothing")).not.toBeInTheDocument();
  });

  it("keeps searchResultLabel without emptyContent", async () => {
    renderCombobox({ searchResultLabel: "Nothing" });
    const user = await open();
    await user.type(search(), "zzz");

    expect(screen.getByRole("status")).toHaveTextContent("Nothing");
  });

  it("has an empty status element while items are listed", async () => {
    const content = jest.fn(() => "Nothing");
    renderCombobox({ emptyContent: content });
    await open();

    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(content).not.toHaveBeenCalled();
  });

  it("gives the function the trimmed text", async () => {
    renderCombobox({ emptyContent: (text) => `No "${text}"` });
    const user = await open();
    await user.type(search(), " zzz ");

    expect(screen.getByRole("status")).toHaveTextContent('No "zzz"');
  });

  it("shows on an empty list, and describes the search box by it", async () => {
    renderCombobox({ list: [], emptyContent: (text) => `Empty "${text}"` });
    await open();

    expect(screen.getByRole("status")).toHaveTextContent('Empty ""');
    expect(search()).toHaveAccessibleDescription('Empty ""');
  });

  it("does not describe the search box while the list has items", async () => {
    renderCombobox({ emptyContent: manage });
    const user = await open();
    await user.type(search(), "zzz");

    expect(search()).not.toHaveAttribute("aria-describedby");
  });

  it("shows nothing while the free-text option is offered", async () => {
    renderCombobox({
      emptyContent: manage,
      freeText: { toItem: (text) => ({ id: text, name: text }) },
    });
    const user = await open();
    await user.type(search(), "zzz");

    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });
});

describe("Combobox keys on a link in the popup", () => {
  it("leaves Enter to a link in the empty content and picks nothing", async () => {
    const onValueChange = renderCombobox({ emptyContent: manage });
    const user = await open();
    await user.type(search(), "zzz");
    await user.tab();
    const link = screen.getByRole("link", { name: "Manage list" });

    expect(link).toHaveFocus();
    expect(prevented(link, "Enter")).toBe(false);
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("leaves Enter to an item's link icon and picks nothing", async () => {
    const onValueChange = renderCombobox({
      link: { name: { linkBuilder: () => "#item", label: "Open it" } },
    });
    await open();

    expect(prevented(screen.getAllByLabelText("Open it")[0]!, "Enter")).toBe(
      false,
    );
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("still picks the marked item on Enter in the search box", async () => {
    const onValueChange = renderCombobox();
    await open();

    expect(prevented(search(), "Enter")).toBe(true);
    expect(onValueChange).toHaveBeenCalledWith(models[0]);
  });

  it("keeps Tab and Shift+Tab inside the popup", async () => {
    renderCombobox({ emptyContent: manage });
    const user = await open();
    await user.type(search(), "zzz");
    const link = screen.getByRole("link", { name: "Manage list" });

    await user.tab();
    expect(link).toHaveFocus();
    await user.tab();
    expect(search()).toHaveFocus();
    await user.tab({ shift: true });
    expect(link).toHaveFocus();
  });

  it("closes on Escape from the link and focuses the trigger", async () => {
    renderCombobox({ emptyContent: manage });
    const user = await open();
    await user.type(search(), "zzz");
    await user.tab();
    await user.keyboard("{Escape}");

    expect(screen.queryByPlaceholderText("Search...")).not.toBeInTheDocument();
    expect(trigger()).toHaveFocus();
  });
});

describe("Combobox drawer focus", () => {
  const drawerTrigger = () =>
    screen.getByRole("button", { name: /please select/i });

  async function openDrawer(isCoarse: boolean) {
    wide = false;
    coarse = isCoarse;
    renderCombobox({ label: "Model" });
    const user = userEvent.setup();
    const button = screen.getByRole("button", { name: /please select/i });
    await user.click(button);
    return { user, button };
  }

  /** vaul and Radix move focus after the close. */
  const settle = () => act(() => new Promise((r) => setTimeout(r, 600)));

  it("focuses the search box with a mouse or keyboard", async () => {
    await openDrawer(false);
    expect(search()).toHaveFocus();
  });

  it("focuses the panel on a touch screen", async () => {
    await openDrawer(true);
    expect(screen.getByRole("dialog")).toHaveFocus();
  });

  it.each([false, true])(
    "gives focus back on Escape (coarse: %s)",
    async (isCoarse) => {
      const { user, button } = await openDrawer(isCoarse);
      await user.keyboard("{Escape}");
      await settle();
      expect(button).toHaveFocus();
    },
  );

  it.each([false, true])(
    "gives focus back after a pick (coarse: %s)",
    async (isCoarse) => {
      const { user } = await openDrawer(isCoarse);
      await user.click(screen.getByRole("option", { name: "Beta" }));
      await settle();
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(document.activeElement).toHaveTextContent("Beta");
    },
  );

  it("names the trigger as before", () => {
    wide = false;
    renderCombobox({ label: "Model" });
    expect(drawerTrigger()).toBeInTheDocument();
  });
});
