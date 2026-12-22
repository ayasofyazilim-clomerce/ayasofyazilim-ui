import fs from "fs";
import path from "path";
import { render } from "@testing-library/react";
import { Combobox } from "../custom/combobox";

/**
 * A `has-[…]` variant takes a selector. `has-[role=dialog]` is not one (the
 * attribute needs its own brackets), so its `:has()` never matched and the
 * class only added a rule browsers drop.
 */
jest.mock("../hooks/use-media-query", () => ({
  useMediaQuery: () => true,
}));

type Item = { id: string; name: string };

describe("Combobox trigger label", () => {
  it("carries no has-[…] class", () => {
    render(
      <Combobox<Item>
        id="country"
        list={[{ id: "1", name: "One" }]}
        selectIdentifier="id"
        selectLabel="name"
        classNames={{ trigger: { label: "app-label" } }}
      />
    );
    const label = document.getElementById("country-value");

    expect(label?.className).not.toMatch(/has-\[/);
    expect(label).toHaveClass("truncate", "app-label");
  });
});

/** ui's sources, without its tests. */
function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "test" ? [] : files(full);
    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

describe("has-[…] variants in ui's sources", () => {
  it("give a selector, not a bare name=value", () => {
    const re = /has-\[\s*[\w-]+\s*[~|^$*]?=/;
    const hits = files(path.join(__dirname, "..")).flatMap((file) =>
      fs
        .readFileSync(file, "utf8")
        .split("\n")
        .flatMap((line, i) =>
          re.test(line)
            ? [`${path.relative(path.join(__dirname, ".."), file)}:${i + 1}`]
            : []
        )
    );
    expect(hits).toEqual([]);
  });
});
