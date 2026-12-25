import { crc32 } from "node:zlib";

/** A zip file with the given files, stored without compression. */
function zip(files: Record<string, string | Uint8Array>): ArrayBuffer {
  const locals: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [path, content] of Object.entries(files)) {
    const name = Buffer.from(path);
    const data = Buffer.from(content as string);
    const common = Buffer.alloc(26);
    common.writeUInt16LE(20, 0);
    common.writeUInt32LE(crc32(data), 10);
    common.writeUInt32LE(data.length, 14);
    common.writeUInt32LE(data.length, 18);
    common.writeUInt16LE(name.length, 22);
    const local = Buffer.concat([
      Buffer.from("PK\x03\x04"),
      common,
      name,
      data,
    ]);
    const rest = Buffer.alloc(14);
    rest.writeUInt32LE(offset, 10);
    central.push(
      Buffer.concat([Buffer.from("PK\x01\x02\x14\x00"), common, rest, name]),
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

export const OFFICE = "http://schemas.openxmlformats.org/officeDocument/2006";
const PACKAGE = "http://schemas.openxmlformats.org/package/2006";
/** For the root element of a part. */
export const NAMESPACES = `xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="${OFFICE}/relationships" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"`;

/** One relationship: `type` is the last part of its address. */
export const relation = (id: string, type: string, to: string, more = "") =>
  `<Relationship Id="${id}" Type="${OFFICE}/relationships/${type}" Target="${to}"${more}/>`;
export const relations = (list: string) =>
  `<Relationships xmlns="${PACKAGE}/relationships">${list}</Relationships>`;

/** A tiny Word file: its body, the relationships of the body, and further parts. */
export function docx(
  body: string,
  bodyRelations = "",
  files: Record<string, string | Uint8Array> = {},
): ArrayBuffer {
  return zip({
    "[Content_Types].xml": `<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="html" ContentType="text/html"/><Default Extension="png" ContentType="image/png"/></Types>`,
    "_rels/.rels": relations(
      relation("r1", "officeDocument", "word/document.xml"),
    ),
    "word/document.xml": `<w:document ${NAMESPACES}><w:body>${body}</w:body></w:document>`,
    "word/_rels/document.xml.rels": relations(bodyRelations),
    ...files,
  });
}

/**
 * jsdom has no `CSSStyleSheet.replaceSync`. A `<style>` in an empty frame parses the
 * text without the rules reaching the test's page.
 */
export function supplyReplaceSync() {
  CSSStyleSheet.prototype.replaceSync = function replaceSync(text) {
    const frame = document.createElement("iframe");
    frame.dataset.parsesStyles = "";
    document.body.append(frame);
    const style = document.createElement("style");
    style.textContent = text;
    frame.contentDocument!.head.append(style);
    Object.defineProperty(this, "cssRules", { value: style.sheet!.cssRules });
    frame.remove();
  };
}
