import {
  findField,
  isSameRow,
  isWithin,
  messageKey,
  parseMember,
  toErrorSchemaTree,
  valueAt,
  withoutMessages,
} from "../custom/schema-form/utils/server-errors.internal";

describe("parseMember", () => {
  it.each([
    ["email", ["email"]],
    ["company.RegisterNumber", ["company", "RegisterNumber"]],
    ["items[0].Name", ["items", 0, "Name"]],
    ["$.items[12].tags[3]", ["items", 12, "tags", 3]],
    ["$[0].name", [0, "name"]],
    ["grid[1][2]", ["grid", 1, 2]],
    ["$price", ["$price"]],
    [" email ", ["email"]],
  ])("reads %s", (member, expected) => {
    expect(parseMember(member)).toEqual(expected);
  });

  it.each([
    "",
    "  ",
    "$",
    "$.",
    "a..b",
    "a.",
    "items[]",
    "items[-1]",
    "items[x]",
    "items[0",
    "__proto__",
    "__proto__.polluted",
    "company.constructor",
    "constructor.prototype.polluted",
    null,
    5,
  ])("names no field with %j", (member) => {
    expect(parseMember(member)).toBeUndefined();
  });
});

describe("findField", () => {
  const fields = [
    [],
    ["email"],
    ["company"],
    ["company", "registerNumber"],
    ["items", 0, "name"],
  ];

  it("ignores case, segment by segment", () => {
    expect(findField(["Email"], fields)).toEqual(["email"]);
    expect(findField(["company", "RegisterNumber"], fields)).toEqual([
      "company",
      "registerNumber",
    ]);
    expect(findField(["Items", 0, "Name"], fields)).toEqual([
      "items",
      0,
      "name",
    ]);
  });

  it("finds nothing for an unknown field, another row, or a shorter path", () => {
    expect(findField(["phone"], fields)).toBeUndefined();
    expect(findField(["items", 1, "name"], fields)).toBeUndefined();
    expect(findField(["items", 0], fields)).toBeUndefined();
    // A property called "0" is not the first row.
    expect(findField(["items", "0", "name"], fields)).toBeUndefined();
  });

  it("prefers the exact case, in either order", () => {
    const twins = [["code"], ["Code"]];
    expect(findField(["Code"], twins)).toEqual(["Code"]);
    expect(findField(["code"], [...twins].reverse())).toEqual(["code"]);
    // The exact part decides even when another part differs.
    expect(
      findField(
        ["Company", "Name"],
        [
          ["company", "name"],
          ["company", "Name"],
        ]
      )
    ).toEqual(["company", "Name"]);
  });

  it("does not guess between two that are equally close", () => {
    expect(findField(["CODE"], [["code"], ["Code"]])).toBeUndefined();
  });

  it("is not confused by a field drawn twice", () => {
    expect(findField(["a"], [["a"], ["a"]])).toEqual(["a"]);
  });
});

describe("data and error schema helpers", () => {
  it("reads own properties only", () => {
    expect(valueAt({ a: [{ b: 1 }] }, ["a", 0, "b"])).toBe(1);
    expect(valueAt({}, ["toString"])).toBeUndefined();
    expect(valueAt(undefined, ["a"])).toBeUndefined();
  });

  it("tells what lies inside a path, by exact case", () => {
    expect(isWithin(["a", 0, "b"], ["a", 0])).toBe(true);
    expect(isWithin(["a"], ["a"])).toBe(true);
    expect(isWithin(["a"], ["a", 0])).toBe(false);
    expect(isWithin(["A", 0], ["a"])).toBe(false);
  });

  it("groups messages by field, each once", () => {
    expect(
      toErrorSchemaTree([
        { path: ["rows", 1, "a"], message: "x" },
        { path: ["rows", 1, "a"], message: "y" },
        { path: ["rows", 1, "a"], message: "x" },
      ])
    ).toEqual({ rows: { 1: { a: { __errors: ["x", "y"] } } } });
  });

  it("takes the server's messages out of any row, and leaves the form's own", () => {
    const shown = {
      0: { a: { __errors: ["own", "x"] }, b: { __errors: ["x"] } },
      3: { a: { __errors: ["x"] } },
    } as never;
    const remove = new Set([messageKey(["rows", 7, "a"], "x")]);
    expect(withoutMessages(shown, ["rows"], remove)).toEqual({
      0: { a: { __errors: ["own"] }, b: { __errors: ["x"] } },
    });
    // On the changed field itself they are what its widget just raised.
    const raised = { __errors: ["x"] } as never;
    expect(withoutMessages(raised, ["rows", 7, "a"], remove)).toEqual(raised);
  });
});

describe("isSameRow", () => {
  const GUID = "00000000-0000-0000-0000-000000000000";
  const A = { name: "A" };
  const B = { name: "B" };

  it.each<[string, unknown[], unknown]>([
    ["unchanged, without an id", [A, B], [A, { name: "Z" }]],
    ["unchanged, with the id of another row", [{ id: 0, ...A }, { id: 0 }], [{ id: 0, ...A }, { id: 0, ...B }]],
    ["an unchanged plain value", ["a", "a"], ["a", "c"]],
    ["the same id, other values", [{ id: 1, ...A }, { id: 2 }], [{ id: 1, ...B }, { id: 2 }]],
  ])("is the same row: %s", (_name, before, after) => {
    expect(isSameRow(before, after, 0)).toBe(true);
  });

  it.each<[string, unknown[], unknown]>([
    ["replaced, one value coincides", [{ ...A, unit: "kg" }], [{ ...B, unit: "kg" }]],
    ["an empty row that is filled", [{ name: "" }], [A]],
    ["a new value in the row", [A], [{ ...A, total: 1 }]],
    ["moved", [A, B], [B, A]],
    ["moved plain values", ["a", "b"], ["b", "a"]],
    ["moved, with ids", [{ id: 1 }, { id: 2 }], [{ id: 2 }, { id: 1 }]],
    ["an id two rows have", [{ id: 1, ...A }, { id: 1, ...B }], [{ id: 1, ...B }, { id: 1, ...A }]],
    ["an id two rows had", [{ id: 1, ...A }, { id: 1 }], [{ id: 1, ...B }, { id: 2 }]],
    ["an id two rows have now", [{ id: 1, ...A }, { id: 2 }], [{ id: 1, ...B }, { id: 1 }]],
    ["id 0", [{ id: 0, ...A }], [{ id: 0, ...B }]],
    ["an empty id", [{ id: "", ...A }], [{ id: "", ...B }]],
    ["one all-zero GUID", [{ id: GUID, ...A }], [{ id: GUID, ...B }]],
    ["two all-zero GUIDs", [{ id: GUID, ...A }, { id: GUID, ...B }], [{ id: GUID, ...B }, { id: GUID, ...A }]],
    ["saved since: id null to 5", [{ id: null, ...A }], [{ id: 5, ...A }]],
    ["saved since: no id to 5", [A], [{ id: 5, ...A }]],
    ["an id under another name", [{ Id: 1, ...A }], [{ Id: 1, ...B }]],
    ["a longer array", [A], [A, B]],
    ["no array any more", [A], undefined],
  ])("is not known to be the same row: %s", (_name, before, after) => {
    expect(isSameRow(before, after, 0)).toBe(false);
  });
});
