import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

/**
 * Components follow the theme's CSS variables. A fixed palette class (`bg-blue-500`) or an arbitrary colour value
 * (`bg-[#fff]`) ignores the theme, so it fails here unless an entry below allows it on purpose.
 */
const SRC = join(__dirname, "..");

const FIXED_COLOUR =
  /\b(bg|text|border-[tblrxyse]|border|ring-offset|ring|inset-ring|inset-shadow|drop-shadow|text-shadow|fill|stroke|from|to|via|outline|divide|shadow|accent|caret|decoration|placeholder)-(slate|gray|zinc|neutral|stone|mauve|olive|mist|taupe|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|black|white)(-\d{2,3})?(\/\d+)?\b/g;
const ARBITRARY_COLOUR = /-\[(#|rgba?\(|hsla?\()/g;

const ANY_CLASS = /[\s\S]*/;

/** Kept fixed on purpose. Each entry pairs a file path (relative to `src`, with `/` separators) with the classes allowed there. */
const ALLOWED: { file: RegExp; classes: RegExp }[] = [
  // Data categories: the badge's named hues, in any shade or opacity.
  {
    file: /^components\/badge\.tsx$/,
    classes:
      /-(purple|emerald|cyan|orange|lime|teal|blue|indigo|pink|rose)-\d{2,3}(\/\d+)?$/,
  },
  // Overlay scrims behind modal surfaces.
  {
    file: /^components\/(dialog|sheet|drawer|alert-dialog)\.tsx$/,
    classes: /^bg-black\/50$/,
  },
  { file: /^components\/tour\.tsx$/, classes: /^fill-black$/ },
  // Scrims over the frozen picture of the screen: they dim a picture, so they are black whatever the theme is, like the
  // overlay behind a dialog. The bars and buttons on top use the tokens.
  {
    file: /^custom\/screen-snip\.tsx$/,
    classes: /^(bg-black\/(80|35)|shadow-black\/55)$/,
  },
  // Drawn over a camera image or a brand mark.
  {
    file: /^custom\/(camera-stream|mrz-camera-scanner|barcode-camera-scanner|credit-card-scanner|document-scanner|tscanify)\//,
    classes: ANY_CLASS,
  },
  { file: /^custom\/draw-pad\/demo\.tsx$/, classes: ANY_CLASS },
  {
    file: /^custom\/(webcam|credit-card-preview|card-brand-icon)\.tsx$/,
    classes: ANY_CLASS,
  },
  { file: /^components\/card-brand-icon\.tsx$/, classes: ANY_CLASS },
  // Document paper: the white page behind a PDF, a picture or a web page.
  {
    file: /^custom\/document-viewer\/renderers\/(pdf|image|text\.internal)\.tsx$/,
    classes: /^bg-white$/,
  },
  // Small shadows.
  { file: /\.tsx?$/, classes: /^shadow-black\/5$/ },
];

/** Folders that draw over a camera image or a brand mark keep a fixed corner. */
const FIXED_RADIUS_FOLDERS =
  /^custom\/(camera-stream|mrz-camera-scanner|barcode-camera-scanner|credit-card-scanner|document-scanner|tscanify)\//;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return path === join(SRC, "test") ? [] : sourceFiles(path);
    }
    return /\.tsx?$/.test(entry.name) &&
      !/\.(test|spec)\.tsx?$/.test(entry.name)
      ? [path]
      : [];
  });
}

/** The stylesheets are scanned too, for `@apply` lines and the like. */
function styleFiles(): string[] {
  const dir = join(SRC, "styles");
  return readdirSync(dir)
    .filter((name) => name.endsWith(".css"))
    .map((name) => join(dir, name));
}

function isAllowed(file: string, cls: string) {
  return ALLOWED.some((a) => a.file.test(file) && a.classes.test(cls));
}

describe("theme tokens", () => {
  it("uses no fixed colours outside the allowlist", () => {
    const offenders: string[] = [];
    for (const path of [...sourceFiles(SRC), ...styleFiles()]) {
      const file = relative(SRC, path).split(sep).join("/");
      readFileSync(path, "utf8")
        .split(/\r?\n/)
        .forEach((line, index) => {
          for (const pattern of [FIXED_COLOUR, ARBITRARY_COLOUR]) {
            for (const match of line.matchAll(pattern)) {
              if (!isAllowed(file, match[0])) {
                offenders.push(`${file}:${index + 1} ${match[0]}`);
              }
            }
          }
        });
    }
    expect(offenders.join("\n")).toBe("");
  });

  it("uses no bare `rounded`, which ignores --radius", () => {
    const bare = /(^|[\s"'`:![])rounded(?=[\s"'`\]]|$)/;
    const offenders: string[] = [];
    for (const path of sourceFiles(SRC)) {
      const file = relative(SRC, path).split(sep).join("/");
      if (!file.endsWith(".tsx") || FIXED_RADIUS_FOLDERS.test(file)) continue;
      readFileSync(path, "utf8")
        .split(/\r?\n/)
        .forEach((line, index) => {
          if (bare.test(line)) offenders.push(`${file}:${index + 1}`);
        });
    }
    expect(offenders.join("\n")).toBe("");
  });
});
