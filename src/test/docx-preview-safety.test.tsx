import { render, waitFor } from "@testing-library/react";
import DOMPurify from "dompurify";
import { DocxPreview } from "../custom/docx-preview";
import { docx, OFFICE, supplyReplaceSync } from "./helpers/docx-file";

// These run the real `docx-preview` on real (tiny) Word files: what it does with a file's own
// links and web pages is the point.

// The first preview loads the package, which takes a while on a busy machine.
jest.setTimeout(40_000);

// `docx-preview` measures older pictures with it; jsdom has no layout.
Object.defineProperty(SVGElement.prototype, "getBBox", {
  value: () => ({ x: 0, y: 0, width: 10, height: 10 }),
});

supplyReplaceSync();

const link = (id: string, text: string) =>
  `<w:p><w:hyperlink r:id="${id}"><w:r><w:t>${text}</w:t></w:r></w:hyperlink></w:p>`;
const target = (id: string, address: string) =>
  `<Relationship Id="${id}" Type="${OFFICE}/relationships/hyperlink" Target="${address}" TargetMode="External"/>`;

async function preview(file: ArrayBuffer) {
  const { container } = render(<DocxPreview file={file} />);
  await waitFor(
    () =>
      expect(container.querySelector("[data-status=ready]")).not.toBeNull(),
    { timeout: 30_000 }
  );
  return container;
}

const withPage = (page: string) =>
  docx(
    '<w:altChunk r:id="r9"/>',
    `<Relationship Id="r9" Type="${OFFICE}/relationships/aFChunk" Target="page.html"/>`,
    { "word/page.html": page }
  );
const pageShownFor = async (page: string) =>
  (await preview(withPage(page))).querySelector("iframe")!.getAttribute("srcdoc")!;

async function linkFor(address: string) {
  const container = await preview(
    docx(link("r9", "the link"), target("r9", address))
  );
  const found = [...container.querySelectorAll("a")].find(
    (a) => a.textContent === "the link"
  );
  if (!found) throw new Error("The link's text is missing");
  return found;
}

describe("DocxPreview with a file from somebody else", () => {
  it.each([
    "javascript:alert(1)",
    "JavaScript:alert(1)",
    " javascript:alert(1)",
    "java&#10;script:alert(1)",
    "data:text/html,hello",
    "vbscript:x",
    "blob:https://example.com/x",
    "file:///C:/x.docx",
    "other.docx",
  ])("shows the text of a link to %j, without the link", async (address) => {
    const a = await linkFor(address);
    expect(a.hasAttribute("href")).toBe(false);
  });

  it.each(["https://example.com/a?b=c", "http://example.com/"])(
    "keeps a link to %s, cut off from the app",
    async (address) => {
      const a = await linkFor(address);
      expect(a.getAttribute("href")).toBe(address);
      expect(a.getAttribute("rel")).toBe("noopener noreferrer");
    }
  );

  it("does not let a link without slashes lead into the app", async () => {
    expect((await linkFor("https:logout")).getAttribute("href")).toBe(
      "https://logout/"
    );
  });

  it("keeps the older kind of picture, which is an SVG image with an address", async () => {
    const container = await preview(
      docx(
        '<w:p><w:r><w:pict xmlns:v="urn:schemas-microsoft-com:vml"><v:shape style="width:10pt;height:10pt"><v:imagedata r:id="r9"/></v:shape></w:pict></w:r></w:p>',
        `<Relationship Id="r9" Type="${OFFICE}/relationships/image" Target="media/a.png"/>`,
        { "word/media/a.png": "picture" }
      )
    );
    expect(container.querySelector("image")?.getAttribute("href")).toMatch(
      /^data:/
    );
  });

  it.each(["mailto:someone@example.com", "tel:+100"])(
    "keeps %s",
    async (address) => {
      expect((await linkFor(address)).getAttribute("href")).toBe(address);
    }
  );

  it("keeps a link inside the document", async () => {
    const container = await preview(
      docx(
        '<w:p><w:hyperlink w:anchor="part2"><w:r><w:t>go</w:t></w:r></w:hyperlink></w:p>'
      )
    );
    // Its bookmark gets the same name: `docx-preview-styles.test.tsx`.
    expect(container.querySelector("a")?.getAttribute("href")).toMatch(
      /^#docx-\d+-part2$/
    );
  });

  it("shows an embedded web page in a frame that can do nothing", async () => {
    const created: Element[] = [];
    const observer = new MutationObserver((records) => {
      for (const { addedNodes } of records) {
        for (const node of addedNodes) {
          if (node instanceof Element) {
            created.push(node, ...node.querySelectorAll("*"));
          }
        }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    const page = "<h1>Hello</h1><script>parent.hacked = true</script>";
    const container = await preview(withPage(page));
    observer.disconnect();

    const frames = container.querySelectorAll("iframe");
    expect(frames).toHaveLength(1);
    const [frame] = frames as unknown as [HTMLIFrameElement];
    expect(frame.getAttribute("sandbox")).toBe("");
    const html = frame.getAttribute("srcdoc") ?? "";
    const heading = "<h1>Hello</h1>";
    expect(html).toContain(heading);
    expect(html).not.toContain("<script");
    // The policy comes before anything of the file's.
    expect(html.indexOf("default-src 'none'")).toBeGreaterThan(0);
    expect(html.indexOf("default-src 'none'")).toBeLessThan(
      html.indexOf(heading)
    );
    // Nor was there ever another frame on the page, not even a hidden one.
    const seen = new Set(
      created.filter(
        // Without the ones of `supplyReplaceSync`.
        (e) => e.tagName === "IFRAME" && !e.hasAttribute("data-parses-styles")
      )
    );
    expect([...seen]).toEqual([frame]);
  });

  const CONNECT = '<link rel="preconnect" href="https://e.example/">';
  it.each([
    ["as it is", CONNECT],
    ["in a page inside it", `<iframe srcdoc='${CONNECT}'></iframe>`],
    ["in a template", `<template shadowrootmode="open">${CONNECT}</template>`],
    ["as a link or a form", '<a href="https://e.example/">a</a><form action="https://e.example/">b</form>'],
  ])("leaves no address in an embedded page: %s", async (_name, html) => {
    const shown = await pageShownFor(`<p>Hello</p>${html}`);
    expect(shown).toContain("<p>Hello</p>");
    expect(shown).not.toMatch(/e\.example|<(?:link|iframe|template|form)/);
  });

  it("keeps the sheet of an embedded page from Word, which is in a comment", async () => {
    const shown = await pageShownFor(
      "<html><head><style><!--\np.a{color:red}\n--></style></head><body><p class=a>Hello</p></body></html>"
    );
    expect(shown).toContain("p.a{color:red}");
    expect(shown).toContain('<p class="a">Hello</p>');
  });

  it("cleans an embedded page also when the app has set up DOMPurify itself", async () => {
    DOMPurify.setConfig({ ADD_TAGS: ["link"], ADD_ATTR: ["href"] });
    try {
      expect(await pageShownFor(`<p>Hello</p>${CONNECT}`)).not.toContain("<link");
    } finally {
      DOMPurify.clearConfig();
    }
  });
});
