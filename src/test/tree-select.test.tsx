import * as React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { useForm } from "react-hook-form";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormMessage,
} from "../components/form";
import {
  TreeSelect,
  countTreeSelectMatches,
  type TreeSelectNode,
  type TreeSelectProps,
} from "../custom/tree-select";

const reasons: TreeSelectNode[] = [
  {
    id: "delivery",
    label: "Delivery",
    children: [
      { id: "late", label: "Arrived late" },
      {
        id: "box",
        label: "Box damaged",
        description: "The outer box was torn or wet",
      },
      { id: "depot", label: "Wrong depot" },
    ],
  },
  {
    id: "product",
    label: "Product",
    children: [
      { id: "broken", label: "Broken" },
      {
        id: "parts",
        label: "Parts",
        children: [{ id: "screw", label: "Screw missing" }],
      },
    ],
  },
];

/** `reasons` with one leaf of Delivery disabled. */
const withDisabled = (id: string): TreeSelectNode[] =>
  reasons.map((group) => ({
    ...group,
    children: group.children?.map((leaf) =>
      leaf.id === id ? { ...leaf, disabled: true } : leaf
    ),
  }));

/** The app: it holds the value. */
function Field({
  initial = [],
  onValueChange,
  ...props
}: Partial<TreeSelectProps> & { initial?: string[] }) {
  const [value, setValue] = React.useState(initial);
  return (
    <TreeSelect
      nodes={reasons}
      aria-label="Return reasons"
      {...props}
      value={value}
      onValueChange={(next) => {
        onValueChange?.(next);
        setValue(next);
      }}
    />
  );
}

function setup(props: React.ComponentProps<typeof Field> = {}) {
  const user = userEvent.setup();
  const onValueChange = jest.fn();
  const view = render(<Field onValueChange={onValueChange} {...props} />);
  return { user, onValueChange, ...view };
}

const group = (name: string | RegExp) =>
  screen.getByRole("button", {
    name: typeof name === "string" ? new RegExp(`^${name}`) : name,
  });
const leaf = (name: string) => screen.getByRole("checkbox", { name });
const queryLeaf = (name: string) => screen.queryByRole("checkbox", { name });
const searchBox = () => screen.getByRole("searchbox");

describe("TreeSelect structure", () => {
  it("renders the open rows on the server", () => {
    const html = renderToString(
      <TreeSelect
        nodes={reasons}
        value={["late"]}
        onValueChange={() => {}}
        defaultExpanded={["delivery"]}
      />
    );
    expect(html).toContain("Arrived late");
    expect(html).toContain('aria-checked="true"');
    expect(html).not.toContain("Broken");
  });

  it("names the field, the search box, each group's list and each check box", () => {
    setup({ defaultExpanded: true });
    const field = screen.getByRole("group", { name: "Return reasons" });
    expect(
      within(field).getByRole("searchbox", { name: "Search..." })
    ).toBeInTheDocument();
    const list = within(field).getByRole("list", { name: "Delivery" });
    expect(within(list).getAllByRole("checkbox")).toHaveLength(3);
    // Explicit, because Safari drops the role from an unstyled list.
    for (const ul of field.querySelectorAll("ul")) {
      expect(ul).toHaveAttribute("role", "list");
    }
    expect(leaf("Box damaged")).toHaveAccessibleDescription(
      "The outer box was torn or wet"
    );
    expect(leaf("Arrived late")).not.toHaveAttribute("aria-describedby");
  });

  it("gives a group aria-expanded, no checked state, and a space before its count", () => {
    setup({ initial: ["late", "depot"] });
    const button = group("Delivery");
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button).not.toHaveAttribute("aria-checked");
    expect(button).not.toHaveAttribute("aria-selected");
    expect(button.textContent).toBe("Delivery 2 chosen");
  });

  it("puts its props on the field, also inside FormControl", () => {
    function InForm() {
      const form = useForm({ defaultValues: { reasons: [] as string[] } });
      React.useEffect(() => {
        form.setError("reasons", { message: "Choose one" });
      }, [form]);
      return (
        <Form {...form}>
          <FormField
            control={form.control}
            name="reasons"
            render={({ field }) => (
              <FormItem>
                <span id="reasons-name">Reasons</span>
                <FormControl>
                  <TreeSelect
                    nodes={reasons}
                    value={field.value}
                    onValueChange={field.onChange}
                    aria-labelledby="reasons-name"
                    className="max-h-96"
                  />
                </FormControl>
                <FormDescription>Why it came back</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
        </Form>
      );
    }
    render(<InForm />);
    const field = screen.getByRole("group", { name: "Reasons" });
    expect(field).toHaveAccessibleDescription("Why it came back Choose one");
    expect(field.id).toMatch(/form-item$/);
    expect(field).toHaveClass("max-h-96");
    expect(field).not.toHaveAttribute("aria-invalid");
    expect(
      field.querySelector('[data-slot="tree-select-list"]')
    ).toHaveClass("border-destructive");
  });

  it("puts test ids on the field, the search box and the rows, only with an id", () => {
    const { unmount } = setup({ id: "reasons", defaultExpanded: true });
    expect(screen.getByTestId("reasons")).toHaveAttribute("role", "group");
    expect(screen.getByTestId("reasons_search")).toBe(searchBox());
    expect(screen.getByTestId("reasons_delivery")).toBe(group("Delivery"));
    expect(screen.getByTestId("reasons_late")).toBe(leaf("Arrived late"));
    unmount();
    const { container } = setup({ defaultExpanded: true });
    expect(
      container.querySelectorAll('[data-testid]:not([data-testid^="lucide-"])')
    ).toHaveLength(0);
  });

  it("keeps two fields with the same leaf ids apart", () => {
    const tree = (name: string): TreeSelectNode[] => [
      {
        id: "a group",
        label: `${name} group`,
        children: [
          {
            id: "a leaf",
            label: `${name} leaf`,
            description: `${name} description`,
          },
        ],
      },
    ];
    const { container } = render(
      <>
        <Field nodes={tree("First")} defaultExpanded aria-label="First" />
        <Field nodes={tree("Second")} defaultExpanded aria-label="Second" />
      </>
    );
    const ids = Array.from(container.querySelectorAll("[id]"), (el) => el.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const name of ["First", "Second"]) {
      const field = within(screen.getByRole("group", { name }));
      const box = field.getByRole("checkbox", { name: `${name} leaf` });
      expect(box).toHaveAccessibleDescription(`${name} description`);
      expect(
        field.getByRole("list", { name: `${name} group` })
      ).toBeInTheDocument();
      fireEvent.click(field.getByText(`${name} leaf`));
      expect(box).toBeChecked();
    }
  });
});

describe("TreeSelect groups", () => {
  it("open and close with a click, Enter and Space, and never change the value", async () => {
    const { user, onValueChange } = setup({ initial: ["late"] });
    const button = group("Delivery");
    await user.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(leaf("Arrived late")).toBeChecked();
    await user.keyboard("{Enter}");
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(queryLeaf("Arrived late")).toBeNull();
    await user.keyboard(" ");
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("show their count, hidden at 0 and with showGroupCount={false}", () => {
    const { unmount } = setup({ initial: ["screw", "gone", "product"] });
    expect(group("Product").textContent).toBe("Product 1 chosen");
    expect(group("Delivery").textContent).toBe("Delivery");
    // Muted text has too little contrast on the hovered row.
    expect(group("Product")).toHaveClass("group/row");
    expect(screen.getByText("1 chosen")).toHaveClass(
      "group-hover/row:text-accent-foreground"
    );
    unmount();
    setup({ initial: ["screw"], showGroupCount: false });
    expect(group("Product").textContent).toBe("Product");
  });

  it("start open as defaultExpanded says, also when the nodes arrive later", () => {
    const open = () =>
      screen
        .queryAllByRole("button", { expanded: true })
        .map((button) => button.textContent);
    for (const [defaultExpanded, expected] of [
      [true, ["Delivery", "Product", "Parts"]],
      [false, []],
      [["product"], ["Product"]],
    ] as const) {
      const props = {
        value: [],
        onValueChange: () => {},
        defaultExpanded: defaultExpanded as boolean | string[],
      };
      const { rerender, unmount } = render(
        <TreeSelect {...props} nodes={[]} />
      );
      expect(open()).toEqual([]);
      rerender(<TreeSelect {...props} nodes={reasons} />);
      expect(open()).toEqual(expected);
      // Read once: a later change doesn't open or close anything.
      rerender(
        <TreeSelect
          {...props}
          nodes={reasons}
          defaultExpanded={defaultExpanded !== true}
        />
      );
      expect(open()).toEqual(expected);
      unmount();
    }
  });

  it("keep Tab away from closed groups and filtered-out rows", async () => {
    const { user } = setup({ defaultExpanded: ["delivery"] });
    const stops = async () => {
      const found: string[] = [];
      searchBox().focus();
      for (;;) {
        await user.tab();
        const active = document.activeElement as HTMLElement;
        if (active === document.body) return found;
        found.push(
          active.role === "checkbox"
            ? (document.querySelector(`label[for="${active.id}"]`)
                ?.textContent ?? "")
            : (active.textContent ?? "")
        );
      }
    };
    expect(await stops()).toEqual([
      "Delivery",
      "Arrived late",
      "Box damaged",
      "Wrong depot",
      "Product",
    ]);
    await user.type(searchBox(), "depot");
    expect(await stops()).toEqual(["Delivery", "Wrong depot"]);
  });
});

describe("TreeSelect leaves", () => {
  it("toggle once with a click on the box or the label, and with Space", async () => {
    const { user, onValueChange } = setup({ defaultExpanded: true });
    await user.click(leaf("Arrived late"));
    expect(onValueChange.mock.calls).toEqual([[["late"]]]);
    await user.click(screen.getByText("Box damaged"));
    expect(onValueChange.mock.calls[1]).toEqual([["late", "box"]]);
    leaf("Arrived late").focus();
    await user.keyboard(" ");
    expect(onValueChange.mock.calls[2]).toEqual([["box"]]);
    expect(onValueChange).toHaveBeenCalledTimes(3);
  });

  it("don't change what is checked until value changes", async () => {
    const onValueChange = jest.fn();
    const props = { nodes: reasons, onValueChange, defaultExpanded: true };
    const { rerender } = render(<TreeSelect {...props} value={[]} />);
    await userEvent.click(leaf("Arrived late"));
    expect(onValueChange).toHaveBeenCalledWith(["late"]);
    expect(leaf("Arrived late")).not.toBeChecked();
    rerender(<TreeSelect {...props} value={["late"]} />);
    expect(leaf("Arrived late")).toBeChecked();
  });

  it("take the focus but don't toggle when disabled, also inside a form", async () => {
    const user = userEvent.setup();
    const onValueChange = jest.fn();
    const clicked: EventTarget[] = [];
    render(
      <form onClick={(event) => clicked.push(event.target)}>
        <Field
          nodes={withDisabled("late")}
          onValueChange={onValueChange}
          defaultExpanded
        />
      </form>
    );
    const box = leaf("Arrived late");
    expect(box).toHaveAttribute("aria-disabled", "true");
    expect(box).not.toHaveAttribute("disabled");
    // jsdom has no layout: these keep the focused row in view and its ring bright.
    expect(box).toHaveClass(
      "scroll-my-2.5",
      "aria-disabled:not-focus-visible:opacity-50"
    );
    await user.click(box);
    expect(box).toHaveFocus();
    // Without preventDefault, Radix stops this click and sends one from its
    // hidden input instead, as if the check box had changed.
    expect(clicked).toEqual([box]);
    await user.keyboard(" ");
    await user.click(screen.getByText("Arrived late"));
    expect(box).not.toBeChecked();
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("keep the focus when a chosen-and-disabled one is unticked for good", async () => {
    const { user, onValueChange } = setup({
      nodes: withDisabled("late"),
      initial: ["late", "box"],
      defaultExpanded: true,
    });
    const box = leaf("Arrived late");
    expect(box).toBeChecked();
    expect(box).not.toHaveAttribute("aria-disabled");
    box.focus();
    await user.keyboard(" ");
    expect(onValueChange.mock.calls).toEqual([[["box"]]]);
    expect(box).not.toBeChecked();
    expect(box).toHaveFocus();
    expect(box).toHaveAttribute("aria-disabled", "true");
    expect(box).not.toHaveAttribute("disabled");
    await user.keyboard(" ");
    expect(onValueChange).toHaveBeenCalledTimes(1);
  });

  it("are all blocked by disabled, while groups and the search still work", async () => {
    const { user, onValueChange } = setup({
      disabled: true,
      initial: ["late"],
    });
    await user.click(group("Delivery"));
    const box = leaf("Arrived late");
    expect(box).toBeChecked();
    expect(box).toBeDisabled();
    await user.click(box);
    await user.click(screen.getByText("Box damaged"));
    expect(onValueChange).not.toHaveBeenCalled();
    await user.type(searchBox(), "screw");
    expect(leaf("Screw missing")).toBeDisabled();
  });

  it("draw what renderLeaf returns, with its state", () => {
    const renderLeaf = jest.fn((node: TreeSelectNode, state) => (
      <>
        {node.label}
        {state.onlyUncheck && " (switched off)"}
      </>
    ));
    const nodes: TreeSelectNode[] = [
      ...withDisabled("late"),
      {
        id: "old",
        label: "Old",
        disabled: true,
        children: [
          { id: "old-1", label: "Old one", description: "Not drawn" },
          { id: "old-2", label: "Old two" },
        ],
      },
    ];
    const props = {
      nodes,
      onValueChange: () => {},
      defaultExpanded: true,
      renderLeaf,
    };
    const state = (id: string) =>
      renderLeaf.mock.calls.filter(([node]) => node.id === id).at(-1)?.[1];
    const { rerender } = render(
      <TreeSelect {...props} value={["late", "box", "old-1"]} />
    );
    expect(leaf("Arrived late (switched off)")).toBeChecked();
    expect(leaf("Old one (switched off)")).toBeChecked();
    expect(screen.queryByText("Not drawn")).toBeNull();
    const only = { checked: true, disabled: false, onlyUncheck: true };
    expect(state("late")).toEqual(only);
    expect(state("old-1")).toEqual(only);
    expect(state("box")).toEqual({ ...only, onlyUncheck: false });
    expect(state("old-2")).toEqual({
      checked: false,
      disabled: true,
      onlyUncheck: false,
    });
    rerender(<TreeSelect {...props} value={[]} />);
    expect(state("late")).toEqual({
      checked: false,
      disabled: true,
      onlyUncheck: false,
    });
    rerender(<TreeSelect {...props} value={["late"]} disabled />);
    expect(state("late")).toEqual({
      checked: true,
      disabled: true,
      onlyUncheck: false,
    });
  });
});

describe("TreeSelect in a form", () => {
  it("never calls onValueChange on a form reset", async () => {
    const user = userEvent.setup();
    const onValueChange = jest.fn();
    render(
      <form>
        <Field
          onValueChange={onValueChange}
          initial={["late"]}
          defaultExpanded
        />
        <button type="reset">Reset</button>
      </form>
    );
    await user.click(leaf("Arrived late"));
    await user.click(leaf("Box damaged"));
    expect(onValueChange).toHaveBeenCalledTimes(2);
    await user.click(screen.getByRole("button", { name: "Reset" }));
    expect(onValueChange).toHaveBeenCalledTimes(2);
    expect(leaf("Arrived late")).not.toBeChecked();
    expect(leaf("Box damaged")).toBeChecked();
  });

  it("doesn't submit with Enter in the search box or on a leaf", async () => {
    const user = userEvent.setup();
    const onValueChange = jest.fn();
    const onSubmit = jest.fn((event: React.FormEvent) =>
      event.preventDefault()
    );
    render(
      <form onSubmit={onSubmit}>
        <input aria-label="Plain" />
        <Field onValueChange={onValueChange} defaultExpanded />
        <button type="submit">Save</button>
      </form>
    );
    // Enter in a plain input does submit this form.
    await user.type(screen.getByRole("textbox"), "{Enter}");
    expect(onSubmit).toHaveBeenCalledTimes(1);
    await user.type(searchBox(), "late{Enter}");
    leaf("Arrived late").focus();
    await user.keyboard("{Enter}");
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onValueChange).not.toHaveBeenCalled();
  });
});

describe("TreeSelect search", () => {
  it("keeps a chosen leaf that is filtered out or in a closed group", async () => {
    const { user, onValueChange } = setup({ initial: ["late", "screw"] });
    await user.type(searchBox(), "depot");
    expect(queryLeaf("Arrived late")).toBeNull();
    // The count still includes what the search hides.
    expect(group("Delivery").textContent).toBe("Delivery 1 chosen");
    await user.click(leaf("Wrong depot"));
    expect(onValueChange).toHaveBeenLastCalledWith(["late", "screw", "depot"]);
  });

  it("brings back the open and closed groups when it is cleared", async () => {
    const { user } = setup({ defaultExpanded: ["product"] });
    await user.click(group("Delivery"));
    await user.click(group("Product"));
    await user.type(searchBox(), "screw");
    expect(leaf("Screw missing")).toBeInTheDocument();
    await user.click(group("Product"));
    await user.clear(searchBox());
    expect(group("Delivery")).toHaveAttribute("aria-expanded", "true");
    expect(group("Product")).toHaveAttribute("aria-expanded", "false");
  });

  it("brings them back when the text comes from outside, too", () => {
    const { rerender } = render(<Field search="" showSearch={false} />);
    fireEvent.click(group("Delivery"));
    rerender(<Field search="screw" showSearch={false} />);
    expect(leaf("Screw missing")).toBeInTheDocument();
    rerender(<Field search="" showSearch={false} />);
    expect(group("Delivery")).toHaveAttribute("aria-expanded", "true");
    expect(group("Product")).toHaveAttribute("aria-expanded", "false");
  });

  it("opens a group closed during it only when the text really changes", () => {
    const { rerender } = render(<Field search="late" />);
    const expanded = () => group("Delivery").getAttribute("aria-expanded");
    fireEvent.click(group("Delivery"));
    expect(expanded()).toBe("false");
    rerender(<Field search="late " />);
    expect(expanded()).toBe("false");
    rerender(<Field search="Late" />);
    expect(expanded()).toBe("false");
    rerender(<Field search="lat" />);
    expect(expanded()).toBe("true");
    // Also when the same text comes back.
    rerender(<Field search="late" />);
    expect(expanded()).toBe("true");
  });

  it("is controlled by search and onSearchChange", () => {
    const onSearchChange = jest.fn();
    const props = { onSearchChange };
    const { rerender } = render(<Field {...props} search="" />);
    fireEvent.change(searchBox(), { target: { value: "late" } });
    expect(onSearchChange).toHaveBeenCalledWith("late");
    expect(searchBox()).toHaveValue("");
    rerender(<Field {...props} search="late" />);
    expect(searchBox()).toHaveValue("late");
    expect(leaf("Arrived late")).toBeInTheDocument();
  });

  it("draws no box and no live region with showSearch={false}", () => {
    render(<Field search="zzz" showSearch={false} />);
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByText("No results found.")).toBeInTheDocument();
  });

  it("runs from one outside box over two fields, announced once, without moving the focus", async () => {
    const other = [{ id: "price", label: "Price came late" }];
    function Screen() {
      const [search, setSearch] = React.useState("");
      const found =
        countTreeSelectMatches(reasons, search) +
        countTreeSelectMatches(other, search);
      return (
        <>
          <input
            type="search"
            aria-label="Search both"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <p role="status">{search ? `${found} results` : ""}</p>
          <Field search={search} showSearch={false} />
          <Field search={search} showSearch={false} nodes={other} />
        </>
      );
    }
    render(<Screen />);
    await userEvent.type(searchBox(), "late");
    expect(searchBox()).toHaveFocus();
    expect(screen.getAllByRole("checkbox")).toHaveLength(2);
    expect(screen.getByRole("status")).toHaveTextContent("2 results");
  });

  it("announces the number of leaves, or the empty text", () => {
    setup();
    const status = screen.getByRole("status");
    const search = (value: string) =>
      fireEvent.change(searchBox(), { target: { value } });
    expect(status).toBeEmptyDOMElement();
    search("late");
    expect(status).toHaveTextContent(/^1 result$/);
    search("delivery");
    expect(status).toHaveTextContent(/^3 results$/);
    search("zzz");
    expect(status).toHaveTextContent("No results found.");
    search("  ");
    expect(status).toBeEmptyDOMElement();
  });

  it("shows new nodes at once", () => {
    const { rerender } = render(<Field search="new" />);
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
    rerender(<Field search="new" nodes={[{ id: "n", label: "New one" }]} />);
    expect(leaf("New one")).toBeInTheDocument();
  });

  it("takes every text as a prop", () => {
    setup({
      initial: ["late"],
      searchPlaceholder: "Ara...",
      emptyText: "Sonuç yok.",
      labels: {
        chosen: (count) => `${count} seçili`,
        results: (count) => `${count} sonuç`,
      },
    });
    const box = screen.getByRole("searchbox", { name: "Ara..." });
    expect(box).toHaveAttribute("placeholder", "Ara...");
    expect(group("Delivery").textContent).toBe("Delivery 1 seçili");
    fireEvent.change(box, { target: { value: "delivery" } });
    expect(screen.getByRole("status")).toHaveTextContent("3 sonuç");
    fireEvent.change(box, { target: { value: "zzz" } });
    expect(screen.getAllByText("Sonuç yok.")).toHaveLength(2);
  });
});
