import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";

describe("cn with the layout spacing tokens", () => {
  it("knows every spacing key globals.css defines", () => {
    const css = readFileSync(join(__dirname, "..", "styles", "globals.css"), "utf8");
    const keys = [...css.matchAll(/^\s*--spacing-([a-z0-9-]+):/gm)].flatMap(([, key]) =>
      key ? [key] : [],
    );

    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) expect(cn("p-4", `p-${key}`)).toBe(`p-${key}`);
  });

  // globals.css adds --spacing-gutter, --spacing-card and --spacing-card-sm to
  // Tailwind's spacing scale; cn() merges them like any other spacing value.
  it.each([
    [["px-6", "p-card-sm"], "p-card-sm"],
    [["gap-2", "gap-gutter"], "gap-gutter"],
    [["py-6", "py-card-sm"], "py-card-sm"],
    [["space-y-2", "space-y-gutter"], "space-y-gutter"],
    [["gap-6", "gap-card"], "gap-card"],
    [["p-card", "p-4"], "p-4"],
    [["p-card-sm", "px-6"], "p-card-sm px-6"],
  ])("cn(%j) gives %j", (classes, merged) => {
    expect(cn(...classes)).toBe(merged);
  });
});

describe("cn keeps tailwind-merge's own merges", () => {
  it.each([
    [["p-2", "p-4"], "p-4"],
    [["px-6", "p-4"], "p-4"],
    [["inline-block", "block"], "block"],
    [["bg-primary", "bg-card"], "bg-card"],
    [["bg-card", "p-card"], "bg-card p-card"],
    [["text-card-foreground", "gap-gutter"], "text-card-foreground gap-gutter"],
    [["hover:bg-card", "hover:p-card-sm"], "hover:bg-card hover:p-card-sm"],
  ])("cn(%j) gives %j", (classes, merged) => {
    expect(cn(...classes)).toBe(merged);
  });
});
