import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

/**
 * Components follow the theme's CSS variables. A fixed palette class (`bg-blue-500`) or an arbitrary colour value
 * (`bg-[#fff]`) ignores the theme, so it fails here unless an entry below allows it on purpose.
 */
const SRC = join(__dirname, "..");

const FIXED_COLOUR =
  /\b(bg|text|border|ring|fill|stroke|from|to|via|outline|divide|shadow|accent|caret|decoration|placeholder)-(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|black|white)(-\d{2,3})?(\/\d+)?\b/g;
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
  // Drawn over a camera image or a brand mark.
  {
    file: /^custom\/(camera-stream|mrz-camera-scanner|barcode-camera-scanner|credit-card-scanner|document-scanner|draw-pad|tscanify)\//,
    classes: ANY_CLASS,
  },
  {
    file: /^custom\/(webcam|credit-card-preview|card-brand-icon)\.tsx$/,
    classes: ANY_CLASS,
  },
  { file: /^components\/card-brand-icon\.tsx$/, classes: ANY_CLASS },
  // Document paper: the white page behind a PDF.
  {
    file: /^custom\/document-viewer\/renderers\/pdf\.tsx$/,
    classes: /^bg-white$/,
  },
  // Small shadows.
  { file: /\.tsx?$/, classes: /^shadow-black\/5$/ },
];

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

function isAllowed(file: string, cls: string) {
  return ALLOWED.some((a) => a.file.test(file) && a.classes.test(cls));
}

describe("theme tokens", () => {
  it("uses no fixed colours outside the allowlist", () => {
    const offenders: string[] = [];
    for (const path of sourceFiles(SRC)) {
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
});
