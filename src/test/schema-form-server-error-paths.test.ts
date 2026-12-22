import {
  findField,
  parseMember,
  rowsMoved,
  toErrorSchemaTree,
  valueAt,
  withoutErrors,
  withValueAt,
} from "../custom/schema-form/utils/server-errors";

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

  it("copies on the way to the value it sets", () => {
    const data = { a: { rows: [1, 2] }, b: {} };
    const next = withValueAt(data, ["a", "rows"], [3]);
    expect(next).toEqual({ a: { rows: [3] }, b: {} });
    expect(data.a.rows).toEqual([1, 2]);
  });

  it("tells an edited row from moved rows", () => {
    const before = { rows: [{ a: 1 }, { a: 2 }, { a: 3 }] };
    const edited = { rows: [{ a: 1 }, { a: 9 }, { a: 3 }] };
    const swapped = { rows: [{ a: 2 }, { a: 1 }, { a: 3 }] };
    expect(rowsMoved(["rows"], before, edited)).toBe(false);
    expect(rowsMoved(["rows"], before, swapped)).toBe(true);
    expect(rowsMoved(["rows"], before, { rows: [{ a: 1 }] })).toBe(true);
    expect(rowsMoved(["rows"], before, {})).toBe(true);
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

  it("takes the server's messages out and leaves the form's own", () => {
    const shown = {
      0: { a: { __errors: ["own", "x"] }, b: { __errors: ["y"] } },
    };
    const server = { 0: { a: { __errors: ["x"] }, b: { __errors: ["y"] } } };
    expect(withoutErrors(shown as never, server as never)).toEqual({
      0: { a: { __errors: ["own"] } },
    });
    // On the changed field itself they are what its widget just raised.
    const raised = { __errors: ["x"] } as never;
    expect(withoutErrors(raised, raised)).toEqual(raised);
  });
});
