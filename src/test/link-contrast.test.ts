import fs from "fs";
import path from "path";
import { contrastRatio, cssColorToHex } from "../lib/theme-custom-color";

const css = fs.readFileSync(
  path.join(__dirname, "../styles/globals.css"),
  "utf8",
);

function token(selector: ":root" | ".dark", name: string): string {
  const escaped = selector.replace(".", "\\.");
  const body = css.match(new RegExp(`^${escaped}\\s*\\{([\\s\\S]*?)^\\}`, "m"));
  const value = body?.[1]?.match(new RegExp(`^\\s*--${name}:\\s*([^;]+);`, "m"));
  if (!value?.[1]) throw new Error(`--${name} not found in ${selector}`);
  return value[1];
}

/** `top` at `alpha` over `bottom`, mixed in sRGB as the browser composites it. */
function over(top: string, bottom: string, alpha: number): string {
  const channels = (colour: string) => {
    const hex = cssColorToHex(colour)!;
    return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  };
  const under = channels(bottom);
  return `#${channels(top)
    .map((value, i) =>
      Math.round(value * alpha + under[i]! * (1 - alpha))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

describe.each([":root", ".dark"] as const)("--link in %s", (mode) => {
  const link = token(mode, "link");
  const background = token(mode, "background");
  const card = token(mode, "card");
  // A table row's `hover:bg-muted/50`, on the page and on a card.
  const muted = token(mode, "muted");
  // An edited grid row's `bg-warning/10`.
  const warning = token(mode, "warning");

  it.each([
    ["the page", background],
    ["a card", card],
    ["a hovered row on the page", over(muted, background, 0.5)],
    ["a hovered row on a card", over(muted, card, 0.5)],
    ["a selected row (muted)", muted],
    ["an edited row on the page", over(warning, background, 0.1)],
    ["an edited row on a card", over(warning, card, 0.1)],
    ["the sidebar", token(mode, "sidebar")],
  ])("reaches 4.5:1 on %s", (_surface, colour) => {
    expect(contrastRatio(link, colour)).toBeGreaterThanOrEqual(4.5);
  });

  it("stands apart from the body text at 3:1", () => {
    expect(
      contrastRatio(link, token(mode, "foreground")),
    ).toBeGreaterThanOrEqual(3);
  });
});
