import { act, render, screen, waitFor } from "@testing-library/react";
import { parseAsync, renderDocument } from "docx-preview";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { renderToString } from "react-dom/server";
import { DocxPreview } from "../custom/docx-preview";
import { cleanDocx, sizeDrawings } from "../custom/docx-styles.internal";
import {
  docx,
  NAMESPACES,
  relation,
  relations,
  supplyReplaceSync,
} from "./helpers/docx-file";

// The real `docx-preview` on tiny Word files. jsdom does not check style values, so only our own
// patterns stand between a payload and the page here. The payloads are balanced: jsdom drops a
// sheet that is not, and such a test would pass for the wrong reason.

// The first preview loads the package, which takes a while on a busy machine.
jest.setTimeout(40_000);

const box = { x: 0, y: 0, width: 10, height: 10 };
const getBBox = jest.fn((): Partial<DOMRect> => box);
const defineGetBBox = () =>
  Object.defineProperty(SVGElement.prototype, "getBBox", {
    configurable: true,
    value: getBBox,
  });

beforeEach(() => {
  supplyReplaceSync();
  defineGetBBox();
  getBBox.mockReset();
  getBBox.mockReturnValue(box);
});

const HIDE = "body{display:none}";
const run = (text: string, properties = "") =>
  `<w:r><w:rPr>${properties}</w:rPr><w:t>${text}</w:t></w:r>`;
const paragraph = (text: string, properties = "", runProperties = "") =>
  `<w:p><w:pPr>${properties}</w:pPr>${run(text, runProperties)}</w:p>`;
const picture = (shape: string) => `<w:p><w:r><w:pict>${shape}</w:pict></w:r></w:p>`;

const styles = (list: string) => ({
  "word/styles.xml": `<w:styles ${NAMESPACES}>${list}</w:styles>`,
});
const numbering = (level: string, before = "") => ({
  "word/numbering.xml": `<w:numbering ${NAMESPACES}>${before}<w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0">${level}</w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`,
  "word/_rels/numbering.xml.rels": relations(
    relation("rId1", "image", "media/a.png")
  ),
  "word/media/a.png": "picture",
});
const theme = (font: string, colour = "4F81BD") => ({
  "word/theme.xml": `<a:theme ${NAMESPACES}><a:themeElements><a:clrScheme name="x"><a:accent1><a:srgbClr val="${colour}"/></a:accent1></a:clrScheme><a:fontScheme><a:majorFont><a:latin typeface="Georgia"/></a:majorFont><a:minorFont><a:latin typeface="${font}"/></a:minorFont></a:fontScheme></a:themeElements></a:theme>`,
});
const fonts = (...names: string[]) => ({
  "word/fontTable.xml": `<w:fonts ${NAMESPACES}>${names
    .map(
      (name) =>
        `<w:font w:name="${name}"><w:embedRegular r:id="f1" w:fontKey="{00112233-4455-6677-8899-AABBCCDDEEFF}"/><w:embedBold r:id="f1" w:fontKey="{00112233-4455-6677-8899-AABBCCDDEEFF}"/></w:font>`
    )
    .join("")}</w:fonts>`,
  "word/_rels/fontTable.xml.rels": relations(
    relation("f1", "font", "fonts/a.odttf")
  ),
  "word/fonts/a.odttf": "font".repeat(20),
});

/** A Word file with every part that `files` holds. */
function file(body: string, files: Record<string, string | Uint8Array> = {}) {
  const parts: [string, string][] = [
    ["styles", "styles.xml"],
    ["numbering", "numbering.xml"],
    ["theme", "theme.xml"],
    ["fontTable", "fontTable.xml"],
    ["footnotes", "footnotes.xml"],
  ];
  return docx(
    body,
    relation("img", "image", "media/a.png") +
      parts
        .filter(([, name]) => `word/${name}` in files)
        .map(([type, name]) => relation(type, type, name))
        .join(""),
    { "word/media/a.png": "picture", ...files }
  );
}

async function preview(data: ArrayBuffer, props = {}) {
  const view = render(<DocxPreview file={data} {...props} />);
  await waitFor(
    () =>
      expect(view.container.querySelector("[data-status=ready]")).not.toBeNull(),
    { timeout: 30_000 }
  );
  return view;
}

const sheetsOf = (container: ParentNode) =>
  [...container.querySelectorAll("style")].map((style) => style.textContent ?? "");
const bodyOf = (container: ParentNode) =>
  container.querySelector<HTMLElement>("[data-docx-preview]")!;
const spanWith = (container: ParentNode, text: string) =>
  [...container.querySelectorAll<HTMLElement>("span")].find(
    (span) => span.textContent === text && !span.firstElementChild
  )!;

/** Everything that the browser could read an address from, without quoted text and base64 data. */
function placesForAddresses(container: ParentNode) {
  const values = sheetsOf(container);
  for (const element of container.querySelectorAll("*")) {
    for (const name of ["style", "fill", "stroke"]) {
      values.push(element.getAttribute(name) ?? "");
    }
  }
  return values
    .join("\n")
    .replace(/url\((["']?)data:[\w/.+-]*;base64,[\w+/]*=*\1\)/g, "")
    .replace(/"[^"]*"/g, '""');
}
const ADDRESS = /url|src\(|image\(|image-set|@import|\\|https?:/i;

describe("DocxPreview keeps the styles of a file inside its box", () => {
  const bullet = `<w:numPicBullet w:numPicBulletId="0"><w:pict><v:shape style="}${HIDE}z{a:b"><v:imagedata r:id="rId1"/></v:shape></w:pict></w:numPicBullet>`;
  it.each<[string, ArrayBuffer]>([
    [
      "a colour",
      file(
        paragraph("t"),
        styles(
          `<w:style w:type="paragraph" w:styleId="x"><w:rPr><w:color w:val="FFF}${HIDE}x{y:z"/></w:rPr></w:style>`
        )
      ),
    ],
    [
      "a size",
      file(
        paragraph("t"),
        styles(
          `<w:style w:type="paragraph" w:styleId="x"><w:rPr><w:sz w:val="1px}${HIDE}x{width:1pt"/></w:rPr></w:style>`
        )
      ),
    ],
    [
      "a style id",
      file(
        paragraph("t"),
        styles(
          `<w:style w:type="paragraph" w:styleId="x{}${HIDE}y"><w:rPr><w:b/></w:rPr></w:style>`
        )
      ),
    ],
    [
      "the text of a list",
      file(
        paragraph("t"),
        numbering(
          `<w:numFmt w:val="decimal"/><w:lvlText w:val="x&quot;}${HIDE}y{content:&quot;"/>`
        )
      ),
    ],
    [
      "the format of a list",
      file(
        paragraph("t"),
        numbering(
          `<w:numFmt w:val="decimal)}${HIDE}y{content:counter(a"/><w:lvlText w:val="%1"/>`
        )
      ),
    ],
    [
      "a picture bullet",
      file(paragraph("t"), numbering(`<w:lvlPicBulletId w:val="0"/>`, bullet)),
    ],
    ["a theme font", file(paragraph("t"), theme(`x}${HIDE}y{z:a`))],
    ["a theme colour", file(paragraph("t"), theme("x", `FFF}${HIDE}y{z:a`))],
    ["the name of a font", file(paragraph("t"), fonts(`x}${HIDE}y{z:a`))],
  ])("when %s adds a rule for the app", async (_name, data) => {
    const { container } = await preview(data);
    expect(getComputedStyle(document.body).display).not.toBe("none");
    const scope = `:where([data-docx-preview="${bodyOf(container).dataset.docxPreview}"]) `;
    const rules = [...container.querySelectorAll("style")].flatMap((style) => [
      ...(style.sheet?.cssRules ?? []),
    ]) as CSSStyleRule[];
    expect(rules.length).toBeGreaterThan(5);
    for (const { selectorText } of rules.filter((rule) => rule.type === 1)) {
      for (const one of selectorText.split(/,\s*/)) {
        expect(one.startsWith(scope)).toBe(true);
      }
    }
  });

  it("drops other rules and selectors, and keeps the good ones beside them", () => {
    const style = document.createElement("style");
    style.textContent = `@media all{.docx p{color:red}}
      .docx p,body,#docx,.docx[id],.docx *,.docx:hover,.docxy,.card .x{color:red}
      section.docx>article p.docx-num-1-0:before,.docx-wrapper{color:blue}`;
    const { content, scope } = cleanDocx([style]);
    const at = `:where([data-docx-preview="${scope}"])`;
    expect(sheetsOf(content)).toEqual([
      `${at} .docx p{color:red}\n${at} section.docx>article p.docx-num-1-0:before,${at} .docx-wrapper{color:blue}`,
    ]);
  });

  it.each(["url(https://e.example/a)", "\\75 rl(https://e.example/a)", "a\\62 c"])(
    "drops the theme font %s",
    async (font) => {
      const { container } = await preview(file(paragraph("t"), theme(font)));
      const css = sheetsOf(container).join("");
      expect(css).not.toContain("--docx-minorHAnsi-font");
      expect(css).toContain('--docx-majorHAnsi-font:"Georgia"');
      expect(css).toContain("--docx-accent1-color:#4F81BD");
    }
  );

  it("declares an embedded font under a name of ours only", async () => {
    const { container } = await preview(
      file(
        paragraph("inline", "", '<w:rFonts w:ascii="app font" w:eastAsia="Other"/>') +
          '<w:p><w:r><w:sym w:font="App Font" w:char="F0B7"/></w:r></w:p>',
        {
          ...styles(
            '<w:style w:type="paragraph" w:styleId="x"><w:rPr><w:rFonts w:ascii="Other" w:eastAsia="App Font"/></w:rPr></w:style>'
          ),
          ...theme("App Font"),
          ...fonts("App Font"),
        }
      )
    );
    const { docxPreview: scope } = bodyOf(container).dataset;
    const alias = `docx-${scope}-font-1`;
    const css = sheetsOf(container).join("\n");
    const faces = css.match(/@font-face\{[^}]*\}/g) ?? [];
    expect(faces).toHaveLength(2);
    for (const face of faces) {
      expect(face).toMatch(`font-family:"${alias}";src:url(`);
    }
    expect(faces[1]).toContain("font-weight:bold");
    expect(css).toContain(`--docx-minorHAnsi-font:"${alias}", "App Font"`);
    expect(css).toMatch(new RegExp(`font-family:Other, "${alias}", ['"]App Font`));
    const symbol = spanWith(container, "\uf0b7");
    for (const text of [spanWith(container, "inline"), symbol]) {
      expect(text.style.fontFamily).toMatch(new RegExp(`^"${alias}", ['"]app font`, "i"));
    }
  });

  it("keeps the place and size of a drawing, but not over the page or with an address", async () => {
    const { container } = await preview(
      file(
        picture(
          '<v:rect style="position:fixed;width:80pt;height:30pt;background:url(https://e.example/a)"/>'
        ) +
          picture('<v:rect style="position:absolute !important;left:5pt;visibility:visible"/>')
      )
    );
    const [fixed, absolute] = container.querySelectorAll<SVGSVGElement>("svg");
    expect(fixed!.getAttribute("style")).toBe("width: 80pt; height: 30pt;");
    expect(absolute!.getAttribute("style")).toBe("position: absolute; left: 5pt;");
  });

  it("drops an address in the colours of a drawing", async () => {
    const { container } = await preview(
      file(
        picture(
          '<v:rect fillcolor="url(https://e.example/a#b)"><v:stroke color="url(https://e.example/c#d)" weight="2pt"/></v:rect>'
        ) + picture('<v:rect fillcolor="#ff0000"/>')
      )
    );
    const [evil, normal] = container.querySelectorAll("rect");
    expect(evil!.hasAttribute("fill")).toBe(false);
    expect(evil!.hasAttribute("stroke")).toBe(false);
    expect(evil!.getAttribute("stroke-width")).toBe("2pt");
    expect(normal!.getAttribute("fill")).toBe("#ff0000");
  });

  it("does not let a style name put the app's classes on an element", async () => {
    const { container } = await preview(
      file(
        `<w:p><w:pPr><w:pStyle w:val="x&#9;fixed&#9;inset-0"/></w:pPr>${run("t")}</w:p>`
      )
    );
    expect(container.querySelector("p")!.className).toBe("docx_x");
  });

  it("leaves no place with an address", async () => {
    const evil = "url(https://e.example/a)";
    const { container } = await preview(
      file(
        paragraph("t", "", `<w:color w:val="${evil}"/><w:rFonts w:ascii="${evil}"/>`) +
          picture(
            `<v:rect style="mask-image:${evil};cursor:${evil},auto;filter:${evil};clip-path:${evil};content:${evil};list-style-image:${evil};background:image-set('https://e.example/a' 1x)" fillcolor="\\75 rl(https://e.example/a)"/>`
          ),
        {
          ...styles(
            `<w:style w:type="paragraph" w:styleId="x"><w:rPr><w:color w:val="F;background:${evil};border-image:${evil}"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="y"><w:rPr><w:color w:val="F;background:\\75 rl(https://e.example/a);content:image-set('https://e.example/a' 1x)"/></w:rPr></w:style>`
          ),
          ...numbering(
            '<w:lvlPicBulletId w:val="0"/>',
            `<w:numPicBullet w:numPicBulletId="0"><w:pict><v:shape style="background:${evil};--docx-rid2:${evil}"><v:imagedata r:id="rId1"/></v:shape></w:pict></w:numPicBullet>`
          ),
        }
      )
    );
    expect(placesForAddresses(container)).not.toMatch(ADDRESS);
    // The picture of the bullet itself is there.
    expect(sheetsOf(container).join("")).toMatch(
      /--docx-rid1:url\(["']?data:image\/png;base64,/
    );
  });

  it("keeps the box closed, also with a class of the app", async () => {
    const { container } = await preview(file(paragraph("t")), {
      className: "contain-none",
    });
    expect(
      container.querySelector<HTMLElement>("[data-status]")!.style.contain
    ).toBe("layout paint style");
  });

  it("keeps the box closed when a CSP blocked the styles in the server's HTML", async () => {
    const element = <DocxPreview file={file(paragraph("t"))} />;
    const container = document.createElement("div");
    document.body.append(container);
    container.innerHTML = renderToString(element);
    for (const styled of container.querySelectorAll("[style]")) {
      styled.removeAttribute("style");
    }
    render(element, { container, hydrate: true, onRecoverableError: () => {} });
    await waitFor(
      () =>
        expect(container.querySelector("[data-status=ready]")).not.toBeNull(),
      { timeout: 30_000 }
    );
    expect(
      container.querySelector<HTMLElement>("[data-status]")!.style.contain
    ).toBe("layout paint style");
  });
});

describe("DocxPreview keeps the ids of a file apart", () => {
  const linked = (name: string) =>
    file(
      `<w:p><w:hyperlink w:anchor="${name}">${run("go")}</w:hyperlink></w:p><w:p><w:bookmarkStart w:id="1" w:name="${name}"/>${run("there")}</w:p>`
    );

  it.each(["app-field", "a b", "50%", "%41", "ş"])(
    "from the app's, with a link that finds its bookmark %j",
    async (name) => {
      const field = document.createElement("input");
      field.id = name;
      const { container } = await preview(linked(name));
      document.body.append(field);
      expect(document.getElementById(name)).toBe(field);
      field.remove();
      const link = container.querySelector("a")!;
      const target = decodeURIComponent(link.getAttribute("href")!.slice(1));
      expect(target).toBe(`docx-${bodyOf(container).dataset.docxPreview}-${name}`);
      expect(container.contains(document.getElementById(target))).toBe(true);
    }
  );

  it("and from those of another preview of the same file", async () => {
    const data = linked("part2");
    const views = [await preview(data), await preview(data)];
    const [first, second] = views.map(({ container }) => ({
      id: container.querySelector("span[id]")!.id,
      scope: bodyOf(container).dataset.docxPreview,
    }));
    expect(first!.id).not.toBe(second!.id);
    expect(first!.scope).not.toBe(second!.scope);
  });
});

describe("DocxPreview limits long values", () => {
  function cleaned(css: string) {
    const style = document.createElement("style");
    style.textContent = `.docx{${css}}`;
    return sheetsOf(cleanDocx([style]).content)[0]!;
  }

  it("drops a value over 2,000 characters", () => {
    expect(cleaned(`color:red;width:${"1".repeat(2000)}`)).toContain("width:1");
    const css = cleaned(`color:red;width:${"1".repeat(2001)}`);
    expect(css).toContain("{color:red}");
  });

  it("keeps a long base64 address, checked to its end", () => {
    const data = "A".repeat(3_000_000);
    expect(
      cleaned(`--docx-rid1:url(data:image/png;base64,${data}==)`).length
    ).toBeGreaterThan(data.length);
    expect(cleaned(`--docx-rid1:url(data:image/png;base64,${data}!)`)).toBe("");
    expect(cleaned("--docx-rid1:url(https://e.example/a)")).toBe("");
    expect(cleaned("--app-colour:#fff")).toBe("");
  });

  it("keeps a long list of counters, without foreign names", () => {
    const counters = Array.from({ length: 200 }, (_, i) => `docx-num-${i}-0 4`);
    const css = cleaned(
      `counter-reset:${[...counters.slice(0, 99), "app-counter 7", "docx-num-x-0 NaN", ...counters.slice(99)].join(" ")}`
    );
    expect(css).toContain(
      `{counter-reset:${[...counters.slice(0, 99), "docx-num-x-0", ...counters.slice(99)].join(" ")}}`
    );
  });

  // Each took seconds, twice as long with every repeat, and showed nothing in the end.
  it.each([
    ["a colour", { value: `${"#aa".repeat(27)}[` }],
    ["no-break spaces in a value", { value: `${"\u00a0".repeat(28)}[` }],
    ["no-break spaces in a selector", { selector: `.docx_a${"\u00a0.b".repeat(27)}#` }],
  ])("gives up at once on a prepared file: %s", (_, { value = "red", selector = ".docx" }: { value?: string; selector?: string }) => {
    CSSStyleSheet.prototype.replaceSync = function () {
      const style = {
        length: 0,
        getPropertyValue: (name: string) => (name === "color" ? value : ""),
      };
      Object.defineProperty(this, "cssRules", {
        value: [{ type: 1, selectorText: selector, style }],
      });
    };
    const start = performance.now();
    expect(cleaned("")).toBe("");
    expect(performance.now() - start).toBeLessThan(1000);
  });

  it("drops a value with the start of a comment, which could swallow what follows", () => {
    // A browser gives a value with `var()` as its raw text; jsdom refuses such a sheet.
    const values: Record<string, string> = {
      width: "var(--docx-a) calc(1/*)",
      content: '"*/) } body { display: none }"',
    };
    CSSStyleSheet.prototype.replaceSync = function () {
      const style = { length: 0, getPropertyValue: (name: string) => values[name] ?? "" };
      Object.defineProperty(this, "cssRules", {
        value: [{ type: 1, selectorText: ".docx", style }],
      });
    };
    expect(cleaned("")).toMatch(/\{content:"[^"]*"\}$/);
  });
});

describe("DocxPreview sizes drawings", () => {
  /** A shape of 100%: as large as its drawing, and nothing while hidden. */
  function measureLikeABrowser() {
    getBBox.mockImplementation(function (this: SVGElement) {
      const drawing = this.closest("svg")!;
      const hidden =
        !this.isConnected || drawing.closest('[style*="display: none"]');
      const size = (name: string, normal: number) =>
        hidden ? 0 : Number(drawing.getAttribute(name) ?? normal);
      return { x: 0, y: 0, width: size("width", 300), height: size("height", 150) };
    } as () => Partial<DOMRect>);
  }
  const sizeOf = (container: ParentNode) => {
    const drawing = container.querySelector("svg")!;
    return [drawing.getAttribute("width"), drawing.getAttribute("height")];
  };

  it.each(["width", "none"])(
    "once they show, also when the library measured nothing, with fit=%s",
    async (fit) => {
      // As when the cleaning takes longer than a frame.
      const frame = jest
        .spyOn(window, "requestAnimationFrame")
        .mockImplementation((callback) => (callback(0), 0));
      measureLikeABrowser();
      const { container } = await preview(file(picture("<v:rect/>")), { fit });
      expect(sizeOf(container)).toEqual(["300", "150"]);
      frame.mockRestore();
    }
  );

  it("when a hidden tab with the preview opens, with fit=none too", async () => {
    let resized = () => {};
    const original = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class {
      constructor(callback: () => void) {
        resized = callback;
      }
      observe() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    let width = 0;
    const clientWidth = jest
      .spyOn(Element.prototype, "clientWidth", "get")
      .mockImplementation(() => width);
    getBBox.mockImplementation(() =>
      width ? box : { x: 0, y: 0, width: 0, height: 0 }
    );
    const { container } = await preview(file(picture("<v:rect/>")), {
      fit: "none",
    });
    expect(sizeOf(container)).toEqual(["0", "0"]);
    width = 400;
    act(() => resized());
    expect(sizeOf(container)).toEqual(["10", "10"]);
    clientWidth.mockRestore();
    globalThis.ResizeObserver = original;
  });

  it("not where nothing can be measured", () => {
    delete (SVGElement.prototype as { getBBox?: unknown }).getBBox;
    const body = document.createElement("div");
    body.innerHTML = '<svg data-docx-drawing="" width="7"><g/></svg>';
    expect(() => sizeDrawings(body)).not.toThrow();
    expect(sizeOf(body)).toEqual(["7", null]);
  });

  it("with an empty shape in place of one that is dropped, which the library measures", () => {
    const drawing = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    drawing.append(document.createElementNS(drawing.namespaceURI, "script"));
    const { content } = cleanDocx([drawing]);
    expect(content.querySelector("svg")!.innerHTML).toBe("<g></g>");
  });
});

describe("DocxPreview shows nothing that it cannot clean", () => {
  it.each<[string, () => void]>([
    [
      "without replaceSync",
      () => delete (CSSStyleSheet.prototype as Partial<CSSStyleSheet>).replaceSync,
    ],
    [
      "when cleaning fails",
      () => {
        CSSStyleSheet.prototype.replaceSync = () => {
          throw new Error("broken");
        };
      },
    ],
  ])("%s", async (_name, breakIt) => {
    breakIt();
    const onError = jest.fn();
    const { container } = render(
      <DocxPreview file={file(paragraph("the file's text"))} onError={onError} />
    );
    expect((await screen.findByRole("alert", {}, { timeout: 30_000 })).textContent).toBe(
      "This document could not be previewed."
    );
    expect(onError).toHaveBeenCalledTimes(1);
    expect(container.querySelector("style, .docx-wrapper")).toBeNull();
    expect(container.textContent).not.toContain("the file's text");
  });
});

// These pass from the first day. They say when the lists no longer hold what the library writes.
describe("The lists of the cleaner", () => {
  const OPTIONS = {
    className: "docx",
    inWrapper: true,
    useBase64URL: true,
    ignoreLastRenderedPageBreak: true,
  };
  const nodesOf = async (data: ArrayBuffer) =>
    renderDocument(await parseAsync(data, OPTIONS), OPTIONS);

  const cells =
    '<w:tr><w:trPr><w:cnfStyle w:val="100000000000"/><w:trHeight w:val="500"/><w:gridBefore w:val="1"/></w:trPr><w:tc><w:tcPr><w:tcW w:w="2000" w:type="dxa"/><w:gridSpan w:val="2"/><w:vMerge w:val="restart"/><w:shd w:fill="auto"/><w:vAlign w:val="center"/><w:textDirection w:val="btLr"/><w:tcBorders><w:top w:val="double" w:sz="12" w:themeColor="accent1"/><w:left w:val="dashed" w:sz="4" w:color="FF0000"/></w:tcBorders></w:tcPr>' +
    `${paragraph("cell")}</w:tc></w:tr><w:tr><w:tc><w:tcPr><w:gridSpan w:val="2"/><w:vMerge/></w:tcPr>${paragraph("merged")}</w:tc></w:tr>`;
  const table = (properties: string) =>
    `<w:tbl><w:tblPr>${properties}<w:tblW w:w="4000" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="4" w:color="auto"/></w:tblBorders><w:tblCellMar><w:left w:w="108"/></w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="2000"/><w:gridCol w:w="2000"/></w:tblGrid>${cells}</w:tbl>`;
  const styleOf = (type: string, id: string, inner: string) =>
    `<w:style w:type="${type}" w:styleId="${id}">${inner}</w:style>`;

  const normal = () =>
    file(
      paragraph("Head", '<w:pStyle w:val="Heading 1"/>') +
        paragraph(
          "all",
          '<w:ind w:left="720" w:right="100" w:hanging="360"/><w:jc w:val="both"/><w:spacing w:before="120" w:after="80" w:line="276" w:lineRule="auto"/><w:pBdr><w:bottom w:val="single" w:sz="6" w:color="auto"/></w:pBdr><w:suppressAutoHyphens/><w:wordWrap w:val="1"/><w:bidi/>',
          '<w:u w:val="wave" w:color="FF0000"/><w:sz w:val="28"/><w:highlight w:val="yellow"/><w:rFonts w:ascii="Times New Roman" w:asciiTheme="minorHAnsi" w:eastAsia="宋体"/><w:b/><w:i/><w:caps/><w:smallCaps/><w:lang w:val="tr"/><w:bdr w:val="single" w:sz="4" w:themeColor="accent1"/>'
        ) +
        paragraph("least", '<w:spacing w:line="300" w:lineRule="atLeast"/>', '<w:vertAlign w:val="superscript"/>') +
        paragraph("one", '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>') +
        table('<w:tblStyle w:val="Grid"/><w:tblLook w:val="06E0"/>') +
        table('<w:tblpPr w:leftFromText="180" w:topFromText="60"/><w:tblCellSpacing w:w="20"/><w:tblLayout w:val="fixed"/>') +
        '<w:p><w:r><w:drawing><w:inline><w:extent cx="400000" cy="400000"/><a:graphic><a:graphicData><a:pic><a:blipFill><a:blip r:embed="img"/><a:srcRect l="10000" t="5000"/></a:blipFill><a:spPr><a:xfrm rot="5400000"><a:off x="0" y="0"/><a:ext cx="400000" cy="400000"/></a:xfrm></a:spPr></a:pic></a:graphicData></a:graphic></w:inline></w:drawing></w:r></w:p>' +
        picture('<v:line from="0,0" to="100pt,20pt"><v:stroke color="red" weight="2pt"/></v:line>') +
        picture('<v:oval style="width:9pt;height:9pt" fillcolor="#ff0000"/>') +
        picture(`<v:rect style="position:absolute;margin-left:10pt;width:120pt;height:30pt;z-index:3"><v:textbox><w:txbxContent>${paragraph("box")}</w:txbxContent></v:textbox></v:rect>`) +
        picture('<v:shape style="width:40pt;height:40pt"><v:imagedata r:id="img"/></v:shape>') +
        '<w:p><w:bookmarkStart w:id="1" w:name="b"/><w:r><w:br/><w:tab/><w:noBreakHyphen/><w:sym w:font="Symbol" w:char="F0B7"/><w:footnoteReference w:id="2"/></w:r><w:hyperlink w:anchor="b"><w:r><w:t>link</w:t></w:r></w:hyperlink></w:p>' +
        '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:left="1440" w:right="1440" w:bottom="1440" w:header="708" w:footer="708"/><w:cols w:num="2" w:space="708" w:sep="1"/></w:sectPr>',
      {
        ...styles(
          '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:asciiTheme="minorHAnsi"/><w:sz w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:pPr><w:jc w:val="start"/></w:pPr></w:style>' +
            styleOf("paragraph", "Heading 1", '<w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:pBdr><w:top w:val="single" w:sz="8" w:themeColor="accent1"/></w:pBdr></w:pPr><w:rPr><w:rFonts w:ascii="Embedded One"/><w:b/><w:color w:val="C00000"/></w:rPr>') +
            styleOf("table", "Grid", '<w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:color="auto"/></w:tblBorders></w:tblPr>' + ["firstRow", "lastRow", "firstCol", "lastCol", "band1Vert", "band2Vert", "band1Horz", "band2Horz"].map((part) => `<w:tblStylePr w:type="${part}"><w:pPr><w:jc w:val="center"/></w:pPr><w:rPr><w:b/></w:rPr><w:tcPr><w:shd w:fill="DDDDDD"/></w:tcPr></w:tblStylePr>`).join(""))
        ),
        ...theme("Georgia Pro"),
        ...fonts("Embedded One"),
        "word/footnotes.xml": `<w:footnotes ${NAMESPACES}><w:footnote w:id="2">${paragraph("note")}</w:footnote></w:footnotes>`,
        ...numbering(
          '<w:start w:val="5"/><w:numFmt w:val="lowerLetter"/><w:suff w:val="space"/><w:lvlText w:val="%1.%2)"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr><w:rPr><w:color w:val="00AA00"/></w:rPr></w:lvl><w:lvl w:ilvl="1"><w:start w:val="2"/><w:numFmt w:val="upperRoman"/><w:lvlText w:val="%2"/></w:lvl><w:lvl w:ilvl="2"><w:lvlPicBulletId w:val="0"/></w:lvl><w:lvl w:ilvl="3"><w:numFmt w:val="bullet"/>',
          '<w:numPicBullet w:numPicBulletId="0"><w:pict><v:shape style="width:12pt;height:12pt"><v:imagedata r:id="rId1"/></v:shape></w:pict></w:numPicBullet>'
        ),
      }
    );

  const manyLists = () => {
    const ids = Array.from({ length: 20 }, (_, id) => id + 1);
    const levels = (id: number) =>
      Array.from(
        { length: 9 },
        (_, level) =>
          `<w:lvl w:ilvl="${level}"><w:start w:val="${id === 1 && level === 0 ? 5 : 1}"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%${level + 1}."/></w:lvl>`
      ).join("");
    return file(paragraph("t"), {
      "word/numbering.xml": `<w:numbering ${NAMESPACES}>${ids
        .map((id) => `<w:abstractNum w:abstractNumId="${id}">${levels(id)}</w:abstractNum>`)
        .join("")}${ids
        .map((id) => `<w:num w:numId="${id}"><w:abstractNumId w:val="${id}"/></w:num>`)
        .join("")}</w:numbering>`,
    });
  };

  /** Selector (or `@font-face`) and declarations of each rule, in one form for before and after. */
  function rulesOf(root: ParentNode) {
    const plain = (text: string) =>
      text
        .replace(/:where\(\[data-docx-preview="\d+"\]\) /g, "")
        .replace(/"docx-\d+-font-1", /g, "")
        .replace(/"docx-\d+-font-1"/g, '"Embedded One"')
        .replace(/'/g, '"')
        .replace(/\s*([,>()+])\s*/g, "$1")
        .trim();
    return sheetsOf(root).flatMap((text) => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(text);
      return ([...sheet.cssRules] as CSSStyleRule[]).map(({ selectorText, style }) => [
        plain(selectorText ?? "@font-face"),
        Object.fromEntries(
          Array.from(style)
            .sort()
            .map((name) => [name, plain(style.getPropertyValue(name))])
        ),
      ]);
    });
  }

  it.each([
    ["one with a bit of everything", normal, 40],
    ["one with 20 lists of nine levels", manyLists, 340],
  ])("lose nothing of a normal file: %s", async (_name, make, least) => {
    const before = document.createElement("div");
    before.append(...(await nodesOf(make())));
    const { content } = cleanDocx(await nodesOf(make()));
    // The library names the theme's fonts without quotes, and empty rules mean nothing.
    const expected = rulesOf(before)
      .filter(([, style]) => Object.keys(style!).length > 0)
      .map(([selector, style]) => [
        selector,
        Object.fromEntries(
          Object.entries(style!).map(([name, value]) => [
            name,
            name.endsWith("HAnsi-font") ? `"${value}"` : value,
          ])
        ),
      ]);
    expect(expected.length).toBeGreaterThan(least);
    expect(rulesOf(content)).toEqual(expected);
  });

  it("hold every tag, attribute, class and inline style of a normal file", async () => {
    // At once, so both have the size that the library measures a frame later.
    const frame = jest
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation((callback) => (callback(0), 0));
    const before = document.createElement("div");
    before.append(...(await nodesOf(normal())));
    const { content, prefix } = cleanDocx(await nodesOf(normal()));
    frame.mockRestore();
    const describe = (root: ParentNode) =>
      [...root.querySelectorAll("*")].map((element) => [
        element.localName,
        Object.fromEntries(
          [...element.attributes]
            .filter(({ name }) => name !== "data-docx-drawing")
            .map(({ name, value }) => [
              name,
              name === "style"
                ? value.replace(/:\s*/g, ":").split(/;\s*/).filter(Boolean).sort()
                : name === "id"
                  ? value.replace(prefix, "")
                  : value,
            ])
        ),
      ]);
    expect(describe(before).length).toBeGreaterThan(60);
    expect(describe(content)).toEqual(describe(before));
  });

  const folder = dirname(dirname(require.resolve("docx-preview")));

  it("were checked against this version of docx-preview", () => {
    const { version } = JSON.parse(
      readFileSync(join(folder, "package.json"), "utf8")
    ) as { version: string };
    // Another version? Check the lists in `docx-styles.internal.ts` against its source again:
    // sections 4.3 and 4.6 of docs/plans/2026-12-24-docx-preview-styles.md.
    expect(version).toBe("0.4.1");
  });

  it("hold every property that its source writes", () => {
    // Partial: it cannot see every way in which the source writes a style.
    const source = readFileSync(join(folder, "dist/docx-preview.mjs"), "utf8");
    const written = new Set(
      [
        ...source.matchAll(/(?:style|cssStyle|output)\[["']([\w-]+)["']\]/gi),
        ...source.matchAll(/\bstyle\.(\w+) = /g),
      ].map(([, name]) => name!.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`))
    );
    // Fields of the library's own objects, and tab stops, which are off.
    for (const other of ["paragraph-props", "run-props", "css-name", "word-spacing"]) {
      written.delete(other);
    }
    expect(written.size).toBeGreaterThan(40);
    const lost = [...written].filter((name) => {
      const style = document.createElement("style");
      const value = name === "position" ? "static" : "1px";
      style.textContent = `.docx{${name}:${value}}`;
      return sheetsOf(cleanDocx([style]).content)[0] === "";
    });
    expect(lost).toEqual([]);
  });
});
