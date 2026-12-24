import { fillTemplate } from "@ayasofyazilim-clomerce/ui/lib/fill-template";

describe("fillTemplate", () => {
  it("fills every placeholder and leaves the rest", () => {
    expect(fillTemplate("a {0} b {1} c {0}", "X", "Y")).toBe("a X b Y c X");
    expect(fillTemplate("none")).toBe("none");
    expect(fillTemplate("{0} of {1}", 1)).toBe("1 of {1}");
  });

  it("does not read a value again", () => {
    expect(fillTemplate("{0} and {1}", "{1}", "$&")).toBe("{1} and $&");
    expect(fillTemplate("from {0}", "$1 $` {0}")).toBe("from $1 $` {0}");
  });
});
