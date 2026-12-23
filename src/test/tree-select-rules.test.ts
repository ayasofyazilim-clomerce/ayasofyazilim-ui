import {
  countTreeSelectMatches,
  type TreeSelectNode,
} from "../custom/tree-select";
import {
  disabledIds,
  leafState,
  leavesOf,
  shownIds,
  toggleId,
} from "../custom/tree-select.internal";

const nodes: TreeSelectNode[] = [
  {
    id: "delivery",
    label: "Delivery",
    children: [
      { id: "late", label: "Arrived late" },
      { id: "box", label: "Box damaged", description: "The box was torn" },
      {
        id: "abroad",
        label: "Abroad",
        children: [
          { id: "customs", label: "Held at customs" },
          { id: "istanbul", label: "İstanbul depot" },
        ],
      },
    ],
  },
  { id: "other", label: "Another reason" },
];

const shown = (search: string, tree = nodes) =>
  Array.from(shownIds(tree, search)).sort();

/** What a click does to the value: the state decides, then the id toggles. */
function click(value: string[], id: string, disabled: Set<string>) {
  const state = leafState(value.includes(id), disabled.has(id), false);
  return state.disabled ? value : toggleId(value, id);
}

describe("TreeSelect leaves", () => {
  it("ticks and unticks an enabled leaf", () => {
    expect(click([], "late", new Set())).toEqual(["late"]);
    expect(click(["late"], "late", new Set())).toEqual([]);
  });

  it("does nothing for a disabled leaf that isn't chosen", () => {
    const value = ["box"];
    expect(click(value, "late", new Set(["late"]))).toBe(value);
  });

  it("unticks a chosen-and-disabled leaf, and doesn't tick it again", () => {
    const disabled = new Set(["late"]);
    const unticked = click(["late", "box"], "late", disabled);
    expect(unticked).toEqual(["box"]);
    expect(click(unticked, "late", disabled)).toBe(unticked);
  });

  it("disables leaves two levels under a disabled group", () => {
    const tree = [{ ...nodes[0]!, disabled: true }, nodes[1]!];
    const disabled = disabledIds(tree);
    expect(disabled.has("customs")).toBe(true);
    expect(disabled.has("late")).toBe(true);
    expect(disabled.has("other")).toBe(false);
  });
});

describe("TreeSelect value", () => {
  it("keeps ids that are not in the tree, and group ids, in their place", () => {
    expect(toggleId(["gone", "late", "delivery"], "late")).toEqual([
      "gone",
      "delivery",
    ]);
    expect(toggleId(["gone", "delivery"], "late")).toEqual([
      "gone",
      "delivery",
      "late",
    ]);
  });

  it("keeps the order, adds a new id last, and sends a duplicate id once", () => {
    expect(toggleId(["b", "a", "b"], "c")).toEqual(["b", "a", "c"]);
    expect(toggleId(["b", "a", "b"], "b")).toEqual(["a"]);
  });

  it("finds a group's leaves at any depth, disabled ones included", () => {
    const tree = [{ ...nodes[0]!, disabled: true }];
    expect(leavesOf(tree).map((leaf) => leaf.id)).toEqual([
      "late",
      "box",
      "customs",
      "istanbul",
    ]);
  });
});

describe("TreeSelect search", () => {
  it("leaves out empty groups and groups of empty groups", () => {
    const tree: TreeSelectNode[] = [
      { id: "empty", label: "Empty", children: [] },
      {
        id: "outer",
        label: "Outer",
        children: [{ id: "inner", label: "Inner", children: [] }],
      },
      { id: "leaf", label: "Leaf" },
    ];
    expect(shown("", tree)).toEqual(["leaf"]);
    expect(shown("inner", tree)).toEqual([]);
    expect(leavesOf(tree).map((leaf) => leaf.id)).toEqual(["leaf"]);
  });

  it("matches the label and the description, and keeps the parents", () => {
    expect(shown("customs")).toEqual(["abroad", "customs", "delivery"]);
    expect(shown("torn")).toEqual(["box", "delivery"]);
    expect(shown("nothing like it")).toEqual([]);
  });

  it("keeps everything inside a matching group", () => {
    expect(shown("abroad")).toEqual([
      "abroad",
      "customs",
      "delivery",
      "istanbul",
    ]);
  });

  it("folds the Turkish I and accents, and ignores spaces around the text", () => {
    const tree = [
      { id: "1", label: "İstanbul" },
      { id: "2", label: "IŞIK" },
      { id: "3", label: "ışık" },
      { id: "4", label: "Café" },
    ];
    expect(shown("istanbul", tree)).toEqual(["1"]);
    expect(shown("isik", tree)).toEqual(["2", "3"]);
    expect(shown(" cafe ", tree)).toEqual(["4"]);
    expect(shown("   ", tree)).toEqual(["1", "2", "3", "4"]);
  });

  it("counts the shown leaves, and all of them without a search", () => {
    expect(countTreeSelectMatches(nodes, "abroad")).toBe(2);
    expect(countTreeSelectMatches(nodes, "late")).toBe(1);
    expect(countTreeSelectMatches(nodes, "zzz")).toBe(0);
    expect(countTreeSelectMatches(nodes, " ")).toBe(5);
  });
});
