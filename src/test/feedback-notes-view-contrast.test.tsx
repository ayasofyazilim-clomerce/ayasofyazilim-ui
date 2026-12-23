import fs from "node:fs";
import path from "node:path";
import React from "react";
import { render } from "@testing-library/react";
import { formatHex, interpolate, wcagContrast } from "culori";
import { FeedbackNotesView } from "../custom/feedback-notes-view";

/**
 * The colour of each kind on the page map. A status token on its own is too pale for a thin outline or a small number on a
 * light page, so the view mixes it with the foreground. These tests read the mix out of the classes the view draws and the
 * tokens out of `globals.css`, so a change to either that makes the map hard to see fails here.
 */

const css = fs.readFileSync(
  path.join(__dirname, "../styles/globals.css"),
  "utf8",
);

function token(selector: ":root" | ".dark", name: string): string {
  const escaped = selector.replace(".", "\\.");
  const body = css.match(new RegExp(`^${escaped}\\s*\\{([\\s\\S]*?)^\\}`, "m"));
  const value = body?.[1]?.match(new RegExp(`^\\s*--${name}:\\s*([^;]+);`, "m"));
  if (!value?.[1]) throw new Error(`--${name} not found in ${selector}`);
  return value[1].trim();
}

/** `a` at `alpha` over `b`, mixed in sRGB as the browser composites a translucent fill. */
const over = (a: string, b: string, alpha: number) =>
  formatHex(interpolate([b, a], "rgb")(alpha));

/** CSS `color-mix(in oklab, a share, b)`. */
const mix = (a: string, b: string, share: number) =>
  formatHex(interpolate([a, b], "oklab")(1 - share));

const TEXT = [
  "Notes (3) · Orders · /en/orders · 1440x900",
  "",
  '1. "a" [element 100,100 300x100]',
  '2. "b" [text 100,300 300x100]',
  '3. "c" [area 100,500 300x100]',
].join("\n");

const KINDS = [
  { n: 1, kind: "element", status: "info" },
  { n: 2, kind: "text", status: "success" },
  { n: 3, kind: "area", status: "warning" },
] as const;

/** The opacity of a class such as the tint of a box: `<utility>-<token>/<percent>`. */
function alphaOf(classes: string, token: string) {
  const found = new RegExp(`(?:^| )bg-${token}/(\\d+)(?: |$)`).exec(classes);
  if (!found) throw new Error(`No tint of ${token} in: ${classes}`);
  return Number(found[1]) / 100;
}

/** The classes the view draws for each kind's box, number and card number, and for its box when it is lit. */
function classesOf(n: number) {
  const draw = (selected: number | null) => {
    const { container, unmount } = render(
      <FeedbackNotesView selected={selected} text={TEXT} />,
    );
    const box = container.querySelector(
      `[data-slot="feedback-notes-view-box"][data-note="${n}"]`,
    ) as HTMLElement;
    const card = container.querySelector(
      `[data-slot="feedback-notes-view-card"][data-note="${n}"]`,
    ) as HTMLElement;
    const frame = container.querySelector(
      '[data-slot="feedback-notes-view-frame"]',
    ) as HTMLElement;
    const classes = {
      frame: frame.className,
      box: box.className,
      number: (box.querySelector("span") as HTMLElement).className,
      cardNumber: (card.querySelector("span") as HTMLElement).className,
    };
    unmount();
    return classes;
  };
  return { rest: draw(null), lit: draw(n) };
}

/** The tokens and the share of the first that a class mixes: `<utility>-[color-mix(in oklab, first share, second)]`. */
function recipe(classes: string, utility: "border" | "bg" | "ring") {
  const found = new RegExp(
    `${utility}-\\[color-mix\\(in_oklab,var\\(--([\\w-]+)\\)_(\\d+)%,var\\(--([\\w-]+)\\)\\)\\]`,
  ).exec(classes);
  if (!found) throw new Error(`No colour mix for ${utility} in: ${classes}`);
  return {
    first: found[1] as string,
    share: Number(found[2]) / 100,
    second: found[3] as string,
  };
}

describe.each([":root", ".dark"] as const)(
  "the colours of the page map in %s",
  (mode) => {
    const background = token(mode, "background");
    // The frame is a muted fill over the page, at the opacity of its own class.
    const frameClasses = classesOf(1).rest.frame;
    const frame = over(
      token(mode, "muted"),
      background,
      alphaOf(frameClasses, "muted"),
    );
    const colourOf = (classes: string, utility: "border" | "bg" | "ring") => {
      const { first, share, second } = recipe(classes, utility);
      expect(second).toBe("foreground");
      return mix(token(mode, first), token(mode, second), share);
    };

    describe.each(KINDS)("$kind", ({ n, status }) => {
      const { rest, lit } = classesOf(n);

      it("mixes the kind's own status token, the same on the box, the map's number and the card's", () => {
        expect(recipe(rest.box, "border").first).toBe(status);
        expect(recipe(rest.number, "bg").first).toBe(status);
        expect(recipe(rest.cardNumber, "bg").first).toBe(status);
        expect(rest.box).toContain(`bg-${status}/`);
      });

      it("keeps the outline at 3:1 against the frame and against its own fill", () => {
        const outline = colourOf(rest.box, "border");
        const tint = over(
          token(mode, status),
          frame,
          alphaOf(rest.box, status),
        );
        expect(wcagContrast(outline, frame)).toBeGreaterThanOrEqual(3);
        expect(wcagContrast(outline, tint)).toBeGreaterThanOrEqual(3);
      });

      it("keeps the number readable on its disc at 4.5:1, on the map and on the card", () => {
        expect(rest.number).toContain("text-background");
        expect(rest.cardNumber).toContain("text-background");
        const disc = colourOf(rest.number, "bg");
        expect(wcagContrast(background, disc)).toBeGreaterThanOrEqual(4.5);
        expect(colourOf(rest.cardNumber, "bg")).toBe(disc);
      });

      it("keeps a lit box's ring at 3:1 against the frame and against the lit fill, in the kind's colour", () => {
        expect(recipe(lit.box, "ring").first).toBe(status);
        const ring = colourOf(lit.box, "ring");
        const tint = over(
          token(mode, status),
          frame,
          alphaOf(lit.box, status),
        );
        expect(wcagContrast(ring, frame)).toBeGreaterThanOrEqual(3);
        expect(wcagContrast(ring, tint)).toBeGreaterThanOrEqual(3);
      });
    });
  },
);
