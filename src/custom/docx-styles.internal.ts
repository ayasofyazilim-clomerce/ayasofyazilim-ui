/**
 * A Word file is somebody else's content, and `docx-preview` writes its style
 * values, fonts, class names and ids into the page as they are. This cleans what
 * it made before it is attached. Only what is on a list below stays; the lists
 * hold all that `docx-preview` 0.4.1 writes, so check them with each update.
 */

import { PLACEHOLDER } from "./docx-safety.internal";

const words = (text: string) => new Set(text.trim().split(/\s+/));

const TAGS = words(`
  style section article header footer div p a span img br wbr sup sub ol li table colgroup col tr td
  svg g rect ellipse line image foreignObject
  math mfrac mrow mtable mtr mtd munder mover munderover msqrt mroot msup msub msubsup mn mo ms`);

/** A name of the library's own, or one of the marks it puts on parts of a table. */
const LIBRARY_CLASS = /^docx(?:-wrapper|_.*|-num-.*)?$/s;
const TABLE_CLASSES = words(`
  first-row last-row first-col last-col odd-col even-col odd-row even-row
  ne-cell nw-cell se-cell sw-cell no-hband no-vband`);

const KEPT_ATTRIBUTES = words(`lang colspan rowspan ${PLACEHOLDER}`);
const DRAWING_ATTRIBUTES = words(
  "fill stroke stroke-width x1 y1 x2 y2 cx cy rx ry width height"
);

/**
 * Written in this order, not the file's: a shorthand before its parts. The library
 * never sets `margin-left` and `margin-inline-start` on one element, nor `border`
 * and one of its sides, where the order of the file would matter.
 */
const PROPERTIES = Array.from(words(`
  color font-family font-size font-style font-weight font-variant text-align text-indent text-transform
  text-decoration text-decoration-line text-decoration-style text-decoration-color
  text-underline-position vertical-align line-height direction writing-mode white-space overflow-wrap hyphens
  width height min-height margin margin-top margin-right margin-bottom margin-left
  padding padding-top padding-right padding-bottom padding-left margin-inline-start margin-inline-end
  border border-top border-right border-bottom border-left border-collapse border-spacing table-layout
  box-sizing box-shadow background background-color display float flex-flow align-items overflow
  column-count column-gap column-rule position left top z-index transform clip-path visibility
  content list-style-position list-style-type counter-reset counter-set counter-increment fill`));

const TEXT = String.raw`"(?:[^"\\\n\r\f]|\\[^\n\r\f])*"|'(?:[^'\\\n\r\f]|\\[^\n\r\f])*'`;
// No `*` anywhere: a comment that a sheet never closes could swallow what follows it.
// Each piece fits one alternative only. With two, a file of 100 characters that fails
// at its end is tried in every combination, and the page stands still.
const VALUE = new RegExp(
  String.raw`^(?:${TEXT}|var\(\s*--docx-[\w-]+\s*\)|(?:calc|counter|rgba?|rotate|scale|rect)\((?:[\w\s.,%+/-]|var\(\s*--docx-[\w-]+\s*\))*\)|#[\da-f]+(?![\da-f])|[\w\s.,%+/\u0080-\uffff-])+$`,
  "i"
);
/** Longer ones overflow the regular expression engine. */
const LONGEST_VALUE = 2000;
const isSafe = (value: string) =>
  value.length <= LONGEST_VALUE && VALUE.test(value);

// One character class without a repeated group: a font has tens of megabytes.
const EMBEDDED =
  /^url\((["']?)data:[a-z\d/.+-]*;base64,[a-z\d+/]*={0,2}\1\)$/i;

const COLOUR = /^#(?:[\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i;
const FONT_NAME = /^[^"'\\;(){}\p{Cc}]{1,200}$/u;

const COMPOUND = String.raw`(?=[a-z.])(?:[a-z][a-z\d]*)?(?:\.[\w\u0080-\uffff-]+)*(?:::?before)?`;
// Not `\s`: a no-break space is a letter of a class name.
const SPACE = String.raw`[ \t\r\n\f]`;
const SELECTOR = new RegExp(
  String.raw`^${COMPOUND}(?:(?:${SPACE}*>${SPACE}*|${SPACE}+)${COMPOUND})*$`
);
const NAMES_THE_LIBRARY = /\.docx(?:-wrapper|_[^\s.:>]*|-num-[^\s.:>]*)?(?![^\s.:>])/;

// `CSSRule.type`; by class, a test environment would need all of them as globals.
const STYLE_RULE = 1;
const FONT_FACE_RULE = 5;

/** Marks the drawings that {@link sizeDrawings} measures. */
const DRAWING = "data-docx-drawing";

const fontKey = (name: string) =>
  name
    .trim()
    .replace(/^(["'])(.*)\1$/s, "$2")
    .toLowerCase();

/** `docx-num-1-0 4 docx-num-1-1 0`: long with many lists, so each pair is checked alone. */
function cleanCounters(value: string): string {
  const parts = value.trim().split(/\s+/);
  return parts
    .flatMap((name, index) => {
      if (!/^docx-num-[\w-]+$/.test(name)) return [];
      const number = parts[index + 1] ?? "";
      return /^-?\d+$/.test(number) ? [name, number] : [name];
    })
    .join(" ");
}

function parseRules(text: string): CSSRule[] {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(text);
  return Array.from(sheet.cssRules);
}

function createCleaner(scope: string, prefix: string) {
  /** The name we give to each embedded font, so the app's fonts stay as they are. */
  const aliases = new Map<string, string>();
  const withAlias = (name: string) => {
    const alias = aliases.get(fontKey(name));
    return alias ? `"${alias}", ${name.trim()}` : name.trim();
  };

  function cleanValue(name: string, value: string): string {
    if (name.startsWith("counter-")) return cleanCounters(value);
    if (!isSafe(value)) return "";
    if (name === "position" && !/^(?:static|relative|absolute)$/.test(value)) {
      return "";
    }
    if (name === "visibility" && value !== "hidden") return "";
    if (name !== "font-family") return value;
    const names = value.match(new RegExp(`(?:${TEXT}|[^,"'])+`, "g")) ?? [];
    return names.map(withAlias).join(", ");
  }

  /** Reads our names from what the browser parsed, never the names in the file. */
  function cleanDeclarations(from: CSSStyleDeclaration): string[] {
    return PROPERTIES.flatMap((name) => {
      const value = cleanValue(name, from.getPropertyValue(name));
      return value ? [`${name}:${value}`] : [];
    });
  }

  /** Browsers keep these as raw text, so each kind has a pattern of its own. */
  function cleanCustomProperties(from: CSSStyleDeclaration): string[] {
    return Array.from(from).flatMap((name) => {
      if (!/^--docx-[\w-]+$/.test(name)) return [];
      const value = from.getPropertyValue(name).trim();
      if (/^--docx-[a-z\d]+-color$/i.test(name)) {
        return COLOUR.test(value) ? [`${name}:${value}`] : [];
      }
      if (/^--docx-(?:major|minor)HAnsi-font$/.test(name)) {
        return FONT_NAME.test(value) ? [`${name}:${withAlias(`"${value}"`)}`] : [];
      }
      return EMBEDDED.test(value) ? [`${name}:${value}`] : [];
    });
  }

  function cleanRule(rule: CSSRule): string {
    const { style } = rule as CSSStyleRule;
    if (rule.type === FONT_FACE_RULE) {
      const alias = aliases.get(fontKey(style.getPropertyValue("font-family")));
      const src = style.getPropertyValue("src");
      if (!alias || !EMBEDDED.test(src)) return "";
      const rest = ["font-weight", "font-style"].flatMap((name) => {
        const value = style.getPropertyValue(name);
        return value && isSafe(value) ? [`;${name}:${value}`] : [];
      });
      return `@font-face{font-family:"${alias}";src:${src}${rest.join("")}}`;
    }
    if (rule.type !== STYLE_RULE) return "";
    const selectors = (rule as CSSStyleRule).selectorText
      .split(",")
      .map((one) => one.trim())
      .filter((one) => SELECTOR.test(one) && NAMES_THE_LIBRARY.test(one))
      // `:where` adds no weight, so the app's own CSS wins or loses as before.
      .map((one) => `:where([data-docx-preview="${scope}"]) ${one}`);
    const body = [...cleanDeclarations(style), ...cleanCustomProperties(style)];
    return selectors.length && body.length
      ? `${selectors.join(",")}{${body.join(";")}}`
      : "";
  }

  function cleanSheets(styles: Iterable<Element>) {
    const sheets = Array.from(styles, (style) => ({
      style,
      rules: parseRules(style.textContent ?? ""),
    }));
    // The library puts the fonts after the styles that use them.
    for (const rule of sheets.flatMap(({ rules }) => rules)) {
      const { style } = rule as CSSFontFaceRule;
      if (rule.type !== FONT_FACE_RULE) continue;
      if (!EMBEDDED.test(style.getPropertyValue("src"))) continue;
      const key = fontKey(style.getPropertyValue("font-family"));
      if (!aliases.has(key)) aliases.set(key, `${prefix}font-${aliases.size + 1}`);
    }
    for (const { style, rules } of sheets) {
      style.textContent = rules.map(cleanRule).filter(Boolean).join("\n");
    }
  }

  // Runs repeat the same few styles, and reading each one takes a while.
  const cleaned = new Map<string, string>();
  function cleanInlineStyle(element: HTMLElement, text: string) {
    let result = cleaned.get(text);
    if (result === undefined) {
      result = cleanDeclarations(element.style).join(";");
      cleaned.set(text, result);
    }
    // This replaces all of it. Not `setAttribute`, which a CSP can block.
    if (result) element.style.cssText = result;
    else element.removeAttribute("style");
  }

  function cleanAttribute(element: Element, name: string, value: string) {
    if (name === "style") {
      cleanInlineStyle(element as HTMLElement, value);
    } else if (name === "class") {
      // The browser's own split: `\s` would also split at a no-break space.
      const kept = [...element.classList].filter(
        (one) => LIBRARY_CLASS.test(one) || TABLE_CLASSES.has(one)
      );
      element.setAttribute("class", kept.join(" "));
    } else if (name === "id") {
      element.setAttribute("id", prefix + value);
    } else if (
      !(
        KEPT_ATTRIBUTES.has(name) ||
        // `makeDocxSafe` checks the links.
        (name === "href" && element.localName === "a") ||
        (value.startsWith("data:") &&
          ((name === "src" && element.localName === "img") ||
            (name === "href" && element.localName === "image"))) ||
        (DRAWING_ATTRIBUTES.has(name) && isSafe(value))
      )
    ) {
      element.removeAttribute(name);
    }
  }

  function cleanElement(element: Element) {
    if (!TAGS.has(element.localName)) {
      element.remove();
      return;
    }
    for (const { name, value } of [...element.attributes]) {
      cleanAttribute(element, name, value);
    }
    for (const child of [...element.children]) cleanElement(child);
    if (element.localName === "svg") {
      element.setAttribute(DRAWING, "");
      // The library measures the first child in the next frame, and throws without one.
      if (!element.firstElementChild) {
        element.append(document.createElementNS(element.namespaceURI, "g"));
      }
    }
  }

  return { cleanSheets, cleanElement };
}

let renders = 0;

/**
 * Cleans the unattached nodes that `docx-preview` made. The element they go in needs
 * `scope` as its `data-docx-preview`: the file's styles reach nothing outside it.
 * Every id starts with `prefix`. Both are new for each render.
 */
export function cleanDocx(nodes: Node[]) {
  renders += 1;
  const scope = `${renders}`;
  const prefix = `docx-${scope}-`;
  const content = document.createDocumentFragment();
  content.append(...nodes);
  const { cleanSheets, cleanElement } = createCleaner(scope, prefix);
  cleanSheets(content.querySelectorAll("style"));
  for (const element of [...content.children]) cleanElement(element);
  return { content, scope, prefix };
}

/**
 * Gives each drawing the size of what it shows. The library does so one frame after it
 * made them, and gets 0 × 0 when they are not on the page yet.
 */
export function sizeDrawings(body: HTMLElement) {
  const drawings = [
    ...body.querySelectorAll<SVGSVGElement>(`svg[${DRAWING}]`),
  ].filter(
    ({ firstElementChild: shape }) =>
      typeof (shape as SVGGraphicsElement | null)?.getBBox === "function"
  );
  const resize = (drawing: Element, width: number, height: number) => {
    drawing.setAttribute("width", `${width}`);
    drawing.setAttribute("height", `${height}`);
  };
  // The browser's default size: a shape of 100% would measure an earlier 0 × 0 again.
  for (const drawing of drawings) resize(drawing, 300, 150);
  const boxes = drawings.map((drawing) =>
    (drawing.firstElementChild as SVGGraphicsElement).getBBox()
  );
  drawings.forEach((drawing, index) => {
    const { x, y, width, height } = boxes[index]!;
    resize(drawing, Math.ceil(x + width), Math.ceil(y + height));
  });
}
