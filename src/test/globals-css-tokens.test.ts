import fs from "fs";
import path from "path";

const css = fs.readFileSync(
  path.join(__dirname, "../styles/globals.css"),
  "utf8",
);

function block(selector: RegExp): string {
  const match = css.match(selector);
  if (!match) throw new Error(`block not found: ${selector}`);
  return match[1] ?? "";
}

describe("globals.css tokens", () => {
  it("defines --destructive-foreground in :root", () => {
    expect(block(/^:root\s*\{([\s\S]*?)^\}/m)).toContain(
      "--destructive-foreground:",
    );
  });

  it("defines --destructive-foreground in .dark", () => {
    expect(block(/^\.dark\s*\{([\s\S]*?)^\}/m)).toContain(
      "--destructive-foreground:",
    );
  });

  it("leaves the tailwind import to the consuming app", () => {
    expect(css).not.toMatch(/^@import\s+["']tailwindcss["']/m);
  });

  it("scans its own modules relative to the stylesheet, in src and dist", () => {
    expect(css).toMatch(/^@source "\.\.\/\*\*\/\*\.\{js,ts,tsx\}";$/m);
  });

  it("has no monorepo-specific @source path", () => {
    expect(css).not.toMatch(/@source\s+["'](\.\.\/){2,}/);
  });
});

describe("globals.css status, link and radius tokens", () => {
  const rootBlock = () => block(/^:root\s*\{([\s\S]*?)^\}/m);
  const darkBlock = () => block(/^\.dark\s*\{([\s\S]*?)^\}/m);
  const themeBlock = () => block(/^@theme inline\s*\{([\s\S]*?)^\}/m);
  const names = [
    "success",
    "success-foreground",
    "warning",
    "warning-foreground",
    "info",
    "info-foreground",
    "link",
  ];

  it("defines the status and link tokens in :root and .dark", () => {
    for (const name of names) {
      expect(rootBlock()).toContain(`--${name}:`);
      expect(darkBlock()).toContain(`--${name}:`);
    }
  });

  it("uses a dark warning-foreground for contrast on amber in both modes", () => {
    const value = "--warning-foreground: oklch(27.9% 0.077 45.635);";
    expect(rootBlock()).toContain(value);
    expect(darkBlock()).toContain(value);
  });

  it("maps the new tokens to tailwind colours", () => {
    for (const name of names) {
      expect(themeBlock()).toContain(`--color-${name}: var(--${name});`);
    }
  });

  it("ties rounded-xs and rounded-2xl to --radius", () => {
    expect(themeBlock()).toContain("--radius-xs: calc(var(--radius) - 8px);");
    expect(themeBlock()).toContain("--radius-2xl: calc(var(--radius) + 6px);");
  });

  it("declares --radius once in :root", () => {
    expect((rootBlock().match(/--radius:/g) ?? []).length).toBe(1);
    expect(rootBlock()).toContain("--radius: 0.625rem;");
  });
});

describe("globals.css card tokens", () => {
  const rootBlock = () => block(/^:root\s*\{([\s\S]*?)^\}/m);
  const darkBlock = () => block(/^\.dark\s*\{([\s\S]*?)^\}/m);

  it("defaults Card's shadow and border to today's look, once, in :root", () => {
    // Tailwind's shadow-sm with its default shadow colour, and the 1px of `border`.
    expect(rootBlock()).toContain(
      "--card-shadow: 0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1);",
    );
    expect(rootBlock()).toContain("--card-border-width: 1px;");
    expect(darkBlock()).not.toContain("--card-shadow");
    expect(darkBlock()).not.toContain("--card-border-width");
  });
});

describe("globals.css chrome tokens", () => {
  const rootBlock = () => block(/^:root\s*\{([\s\S]*?)^\}/m);
  const darkBlock = () => block(/^\.dark\s*\{([\s\S]*?)^\}/m);
  const themeBlock = () => block(/^@theme inline\s*\{([\s\S]*?)^\}/m);
  const surface = () => block(/^@utility chrome-surface\s*\{([\s\S]*?)^\}/m);
  const names = [
    "chrome",
    "chrome-foreground",
    "chrome-highlight",
    "chrome-highlight-foreground",
    "chrome-canvas",
  ];

  it("defines the chrome tokens in :root and .dark and maps them to colours", () => {
    for (const name of names) {
      expect(rootBlock()).toContain(`--${name}:`);
      expect(darkBlock()).toContain(`--${name}:`);
      expect(themeBlock()).toContain(`--color-${name}: var(--${name});`);
    }
  });

  it("draws the header's line from --chrome-line, else the highlight, with no default of its own", () => {
    expect(themeBlock()).toContain(
      "--color-chrome-line: var(--chrome-line, var(--chrome-highlight));",
    );
    expect(rootBlock()).not.toContain("--chrome-line:");
    expect(darkBlock()).not.toContain("--chrome-line:");
  });

  it("points a chrome surface's tokens at the chrome, and primary at the highlight", () => {
    expect(surface()).toContain("background-color: var(--chrome);");
    expect(surface()).toContain("--background: var(--chrome);");
    expect(surface()).toContain("--foreground: var(--chrome-foreground);");
    expect(surface()).toContain("--ring: var(--chrome-foreground);");
    expect(surface()).toContain("--primary: var(--chrome-highlight);");
    expect(surface()).toContain("--secondary: var(--chrome-highlight);");
    expect(surface()).toContain("--sidebar: var(--chrome);");
    for (const token of [
      "--muted-foreground",
      "--accent",
      "--border",
      "--input",
      "--sidebar-accent",
      "--sidebar-border",
    ]) {
      expect(surface()).toMatch(new RegExp(`${token}: color-mix\\(`));
    }
  });

  it("fills the rail from --chrome-rail, falling back to --chrome", () => {
    const rail = block(/^@utility chrome-rail\s*\{([\s\S]*?)^\}/m);
    expect(rail).toContain("@apply chrome-surface;");
    expect(rail).toContain("background-color: var(--chrome-rail, var(--chrome));");
    expect(rail).toContain("--sidebar: var(--chrome-rail, var(--chrome));");
  });
});
