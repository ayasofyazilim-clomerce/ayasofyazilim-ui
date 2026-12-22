import {
  findField,
  isSameRow,
  isWithin,
  messageKey,
  parseMember,
  toErrorSchemaTree,
  valueAt,
  withoutMessages,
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
  const same = (before: unknown, after: unknown, isRecalculated = false) =>
    isSameRow(before, after, 0, isRecalculated);

  it("knows a row by its id", () => {
    expect(same([{ id: 1, a: "x" }], [{ id: 1, a: "y" }])).toBe(true);
    expect(same([{ id: 1, a: "x" }], [{ id: 2, a: "x" }])).toBe(false);
    // Also when the app's answer to an edit moves it.
    expect(
      same([{ id: 1 }, { id: 2 }], [{ id: 2 }, { id: 1 }], true)
    ).toBe(false);
  });

  it("is not the same in an array of another length, or that is gone", () => {
    expect(same([{ a: 1 }], [{ a: 1 }, {}])).toBe(false);
    expect(same([{ a: 1 }], undefined)).toBe(false);
  });

  it("is the same when it only gained values, or kept one of its own", () => {
    expect(same([{ a: "" }, {}], [{ a: "1" }, {}])).toBe(true);
    expect(
      same([{ a: "x", at: 1 }, { a: "y" }], [{ a: "x", at: 2 }, { a: "y" }])
    ).toBe(true);
  });

  it("is in doubt without a value of its own, unless it was recalculated", () => {
    const before = [{ kind: "k", n: 1 }, { kind: "k", n: 1 }];
    const after = [{ kind: "k", n: 5 }, { kind: "k", n: 5 }];
    expect(same(before, after)).toBe(false);
    expect(same(before, after, true)).toBe(true);
    // The unchanged value was another row's too, or is now.
    const own = [{ k: 1, a: "x" }, { k: 2 }];
    const shared = [{ k: 1, a: "z" }, { k: 1 }];
    expect(same(own, shared)).toBe(false);
    expect(same(shared, own)).toBe(false);
  });

  it("is another when a value came from another row, or went to one", () => {
    // Renumbered: the unchanged number proves nothing.
    expect(
      same([{ n: 1, a: "x" }, { n: 2, a: "y" }], [{ n: 1, a: "y" }, { n: 2, a: "z" }], true)
    ).toBe(false);
    expect(
      same([{ n: 1, a: "x" }, { n: 2, a: "y" }], [{ n: 1, a: "w" }, { n: 2, a: "x" }], true)
    ).toBe(false);
  });

  it("knows a plain value only while it is unchanged", () => {
    expect(same(["a", "b"], ["a", "c"])).toBe(true);
    expect(same(["a", "b"], ["c", "b"], true)).toBe(false);
  });
});
