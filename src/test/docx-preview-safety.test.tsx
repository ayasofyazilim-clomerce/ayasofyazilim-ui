import { render, waitFor } from "@testing-library/react";
import { crc32 } from "node:zlib";
import { DocxPreview } from "../custom/docx-preview";

// These run the real `docx-preview` on real (tiny) Word files: what it does with a file's own
// links and web pages is the point.

// The first preview loads the package, which takes a while on a busy machine.
jest.setTimeout(40_000);

// `docx-preview` measures older pictures with it; jsdom has no layout.
Object.defineProperty(SVGElement.prototype, "getBBox", {
  value: () => ({ x: 0, y: 0, width: 10, height: 10 }),
});

/** A zip file with the given text files, stored without compression. */
function zip(files: Record<string, string>): ArrayBuffer {
  const locals: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [path, text] of Object.entries(files)) {
    const name = Buffer.from(path);
    const data = Buffer.from(text);
    const common = Buffer.alloc(26);
    common.writeUInt16LE(20, 0);
    common.writeUInt32LE(crc32(data), 10);
    common.writeUInt32LE(data.length, 14);
    common.writeUInt32LE(data.length, 18);
    common.writeUInt16LE(name.length, 22);
    const local = Buffer.concat([Buffer.from("PK\x03\x04"), common, name, data]);
    const rest = Buffer.alloc(14);
    rest.writeUInt32LE(offset, 10);
    central.push(
      Buffer.concat([Buffer.from("PK\x01\x02\x14\x00"), common, rest, name])
    );
    locals.push(local);
    offset += local.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(18);
  end.writeUInt16LE(central.length, 4);
  end.writeUInt16LE(central.length, 6);
  end.writeUInt32LE(directory.length, 8);
  end.writeUInt32LE(offset, 12);
  const all = Buffer.concat([
    ...locals,
    directory,
    Buffer.from("PK\x05\x06"),
    end,
  ]);
  return new Uint8Array(all).buffer;
}

const OFFICE = "http://schemas.openxmlformats.org/officeDocument/2006";
const PACKAGE = "http://schemas.openxmlformats.org/package/2006";

function docx(
  body: string,
  relations = "",
  files: Record<string, string> = {}
): ArrayBuffer {
  return zip({
    "[Content_Types].xml": `<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="html" ContentType="text/html"/></Types>`,
    "_rels/.rels": `<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="r1" Type="${OFFICE}/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
    "word/document.xml": `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="${OFFICE}/relationships"><w:body>${body}</w:body></w:document>`,
    "word/_rels/document.xml.rels": `<Relationships xmlns="${PACKAGE}/relationships">${relations}</Relationships>`,
    ...files,
  });
}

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
    expect(container.querySelector("a")?.getAttribute("href")).toBe("#part2");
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
    const container = await preview(
      docx(
        '<w:altChunk r:id="r9"/>',
        `<Relationship Id="r9" Type="${OFFICE}/relationships/aFChunk" Target="page.html"/>`,
        { "word/page.html": page }
      )
    );
    observer.disconnect();

    const frames = container.querySelectorAll("iframe");
    expect(frames).toHaveLength(1);
    const [frame] = frames as unknown as [HTMLIFrameElement];
    expect(frame.getAttribute("sandbox")).toBe("");
    const html = frame.getAttribute("srcdoc") ?? "";
    expect(html).toContain(page);
    // The policy comes before anything of the file's.
    expect(html.indexOf("default-src 'none'")).toBeGreaterThan(0);
    expect(html.indexOf("default-src 'none'")).toBeLessThan(html.indexOf(page));
    // Nor was there ever another frame on the page, not even a hidden one.
    const seen = new Set(created.filter((e) => e.tagName === "IFRAME"));
    expect([...seen]).toEqual([frame]);
  });
});
