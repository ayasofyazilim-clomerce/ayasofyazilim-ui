// Import the helper FIRST: its jest.mock calls must register before the grid loads.
import { setupGridMocks, testResources } from "./helpers/grid-test-setup";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MasterDataGrid } from "../custom/master-data-grid";
import type {
  GroupingConfig,
  MasterDataGridConfig,
  MasterDataGridResources,
  SelectionConfig,
} from "../custom/master-data-grid/types";

setupGridMocks();

interface Item {
  id: string;
  name: string;
  kind: string | null;
  shelf: string;
}
const item = (
  id: string,
  name: string,
  kind: string | null,
  shelf = "x"
): Item => ({ id, name, kind, shelf });
const data = [
  item("1", "Alpha", "A"),
  item("2", "Bravo", "A"),
  item("3", "Charlie", "A", "y"),
  item("4", "Delta", "B"),
  item("5", "Echo", "B", "y"),
  item("6", "Foxtrot", null),
];

interface Options {
  grouping?: Partial<GroupingConfig>;
  selection?: Partial<SelectionConfig<Item>>;
  t?: MasterDataGridResources;
}

const configOf = ({ grouping, selection, t = testResources }: Options) =>
  ({
    localization: { locale: "en-US", timeZone: "UTC", lang: "en" },
    schema: {
      type: "object",
      properties: {
        name: { type: "string", title: "Name" },
        kind: { type: "string", title: "Kind" },
        shelf: { type: "string", title: "Shelf" },
      },
    },
    t,
    getRowId: (row: Item) => row.id,
    grouping: { enabled: true, groupBy: ["kind"], ...grouping },
    ...(selection && { selection: { enabled: true, ...selection } }),
  }) as unknown as MasterDataGridConfig<Item>;

const setup = (options: Options = {}, rows = data) =>
  render(<MasterDataGrid data={rows} config={configOf(options)} />);

const header = (name: string) => screen.getByRole("button", { name });
const expanded = (name: string) => header(name).getAttribute("aria-expanded");

describe("MasterDataGrid group headers with the keyboard", () => {
  it("draws each group header as a button that says whether it is open", () => {
    setup();
    const a = header("A (3)");
    expect(a).toHaveAttribute("type", "button");
    expect(a).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Alpha")).toBeNull();

    fireEvent.click(a);
    expect(expanded("A (3)")).toBe("true");
    expect(screen.getByText("Alpha")).toBeInTheDocument();
  });

  it("can be reached with Tab and opened with Enter and folded with Space", async () => {
    const user = userEvent.setup();
    setup();
    const a = header("A (3)");
    // Tab from the top of the page until the header has focus.
    for (let i = 0; i < 40 && document.activeElement !== a; i++) {
      await user.tab();
    }
    expect(a).toHaveFocus();

    await user.keyboard("{Enter}");
    expect(expanded("A (3)")).toBe("true");
    expect(screen.getByText("Alpha")).toBeInTheDocument();

    await user.keyboard(" ");
    expect(expanded("A (3)")).toBe("false");
    expect(screen.queryByText("Alpha")).toBeNull();
  });

  it("reports one change for one click on the header", () => {
    const onExpandedChange = jest.fn();
    setup({ grouping: { onExpandedChange } });
    fireEvent.click(header("B (2)"));
    expect(onExpandedChange).toHaveBeenCalledTimes(1);
    expect(onExpandedChange).toHaveBeenLastCalledWith({ "kind:B": true });
  });

  it("still opens the group on a click elsewhere in the header row", () => {
    setup();
    fireEvent.click(header("B (2)").closest("tr")!);
    expect(expanded("B (2)")).toBe("true");
  });

  it("puts the group checkbox before the header, and the checkbox does not fold the group", async () => {
    const user = userEvent.setup();
    setup({ selection: { groupCheckbox: true } });
    const box = screen.getByRole("checkbox", { name: "Select group A" });
    box.focus();
    await user.tab();
    expect(header("A (3)")).toHaveFocus();

    await user.click(box);
    expect(box).toBeChecked();
    expect(expanded("A (3)")).toBe("false");
  });

  it("names the group without a value, in English by default", () => {
    setup({ selection: { groupCheckbox: true } });
    expect(header("No value (1)")).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.getByRole("checkbox", { name: "Select group No value" })
    ).toBeInTheDocument();
  });

  it("names the group without a value with the app's text", () => {
    setup({
      selection: { groupCheckbox: true },
      t: { ...testResources, "table.noGroupValue": "Empty kind" },
    });
    expect(header("Empty kind (1)")).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: "Select group Empty kind" })
    ).toBeInTheDocument();
  });

  it("gives nested groups their own buttons", async () => {
    const user = userEvent.setup();
    setup({ grouping: { groupBy: ["kind", "shelf"] } });
    fireEvent.click(header("A (3)"));
    const inner = header("x (2)");
    expect(inner).toHaveAttribute("aria-expanded", "false");
    inner.focus();
    await user.keyboard("{Enter}");
    expect(expanded("x (2)")).toBe("true");
    expect(screen.getByText("Alpha")).toBeInTheDocument();
    expect(screen.queryByText("Charlie")).toBeNull();
  });

  describe("renderGroupLabel", () => {
    const renderGroupLabel: GroupingConfig["renderGroupLabel"] = ({
      groupValue,
      subRowCount,
      isExpanded,
      depth,
    }) => (
      <span>{`Kind ${groupValue}: ${subRowCount} rows, ${isExpanded ? "open" : "shut"}, depth ${depth}`}</span>
    );

    it("puts the app's label inside the header button", async () => {
      const user = userEvent.setup();
      setup({ grouping: { renderGroupLabel } });
      const a = header("Kind A: 3 rows, shut, depth 0");
      expect(a).toHaveAttribute("aria-expanded", "false");
      // The library draws the arrow.
      expect(a.querySelector("svg")).not.toBeNull();
      a.focus();
      await user.keyboard("{Enter}");
      expect(header("Kind A: 3 rows, open, depth 0")).toHaveAttribute(
        "aria-expanded",
        "true"
      );
      expect(screen.getByText("Alpha")).toBeInTheDocument();
    });

    it("gets the group's name, also for the group without a value", () => {
      const byName: GroupingConfig["renderGroupLabel"] = ({
        label,
        hasValue,
      }) => <span>{`${hasValue ? "Kind" : "No kind"}: ${label}`}</span>;
      setup({
        grouping: { renderGroupLabel: byName },
        t: { ...testResources, "table.noGroupValue": "Empty kind" },
      });
      expect(header("Kind: A")).toBeInTheDocument();
      // Not "null": the name the grid gives that group.
      expect(header("No kind: Empty kind")).toBeInTheDocument();
    });

    it("gets the groupLabelField label as the name", () => {
      const byName: GroupingConfig["renderGroupLabel"] = ({ label }) => (
        <span>{`Kind ${label}`}</span>
      );
      setup(
        { grouping: { renderGroupLabel: byName, groupLabelField: "name" } },
        [...data, item("A", "Head A", "Z")]
      );
      expect(header("Kind Head A")).toBeInTheDocument();
    });

    it("wins over groupFallbackRenderer", () => {
      const groupFallbackRenderer = jest.fn(() => <span>fallback</span>);
      setup({ grouping: { renderGroupLabel, groupFallbackRenderer } });
      expect(header("Kind B: 2 rows, shut, depth 0")).toBeInTheDocument();
      expect(screen.queryByText("fallback")).toBeNull();
      expect(groupFallbackRenderer).not.toHaveBeenCalled();
    });
  });

  it("leaves a groupFallbackRenderer header as it was", () => {
    setup({
      grouping: {
        groupFallbackRenderer: ({ groupValue }) => (
          <span>{`custom-${groupValue}`}</span>
        ),
      },
    });
    const row = screen.getByText("custom-A").closest("tr")!;
    expect(within(row).queryByRole("button")).toBeNull();
    fireEvent.click(row);
    expect(screen.getByText("Alpha")).toBeInTheDocument();
  });

  describe("hideGroupParentRows", () => {
    interface Party {
      id: string;
      name: string;
      parentId: string | null;
    }
    const parties: Party[] = [
      { id: "h1", name: "Head One", parentId: null },
      { id: "c1", name: "Child One", parentId: "h1" },
      { id: "c2", name: "Child Two", parentId: "h1" },
    ];
    const renderParties = () =>
      render(
        <MasterDataGrid
          data={parties}
          config={
            {
              localization: { locale: "en-US", timeZone: "UTC", lang: "en" },
              schema: {
                type: "object",
                properties: {
                  name: { type: "string", title: "Name" },
                  parentId: { type: "string", title: "Parent" },
                },
              },
              t: testResources,
              getRowId: (row: Party) => row.id,
              grouping: {
                enabled: true,
                groupBy: ["parentId"],
                expanded: true,
                hideNullGroups: true,
                groupLabelField: "name",
                hideGroupParentRows: true,
              },
            } as unknown as MasterDataGridConfig<Party>
          }
        />
      );

    it("names the parent row's toggle after its group and says whether it is open", async () => {
      const user = userEvent.setup();
      renderParties();
      const toggle = header("Head One");
      expect(toggle).toHaveAttribute("type", "button");
      expect(toggle).toHaveAttribute("aria-expanded", "true");
      expect(screen.queryByRole("button", { name: "Collapse" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Expand" })).toBeNull();

      toggle.focus();
      await user.keyboard("{Enter}");
      expect(expanded("Head One")).toBe("false");
      expect(screen.queryByText("Child One")).toBeNull();
    });
  });
});
