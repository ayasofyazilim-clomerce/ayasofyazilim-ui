/**
 * A Word file is somebody else's content. `docx-preview` shows two parts of it
 * as they are: links, whatever their address, and embedded web pages, in a
 * frame that belongs to the app. Both could run the file's own scripts with the
 * rights of the signed-in person.
 */

type DocxElement = { tagName: string; [prop: string]: unknown };
type CreateNode = (element: DocxElement | Node | string) => Node;

/** Marks where an embedded page goes until its frame is made. */
const PLACEHOLDER = "data-docx-embedded";

/**
 * What goes before the HTML of somebody else's page in an `<iframe sandbox="">`:
 * no scripts, no forms and no requests, only what the file itself carries.
 */
export const LOCKED_PAGE_POLICY =
  "<!doctype html><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'\">";

const LINK_PROTOCOLS = ["http:", "https:", "mailto:", "tel:"];

/**
 * `docx-preview`'s way to create elements, but with an empty box in place of
 * each frame: the page's HTML is then set on the box (`box.srcdoc`), where it
 * does nothing, and {@link makeDocxSafe} puts it in a locked frame.
 */
export function withoutFrames(create: () => CreateNode): CreateNode {
  return (element) => {
    const isFrame =
      typeof element === "object" &&
      !(element instanceof Node) &&
      element.tagName === "iframe";
    if (!isFrame) return create()(element);
    const box = document.createElement("div");
    box.setAttribute(PLACEHOLDER, "");
    return box;
  };
}

/** The browser's own parser, so `java\nscript:` is seen as what it is. */
function isSafeLink(href: string): boolean {
  if (href.startsWith("#")) return true;
  try {
    return LINK_PROTOCOLS.includes(new URL(href).protocol);
  } catch {
    // Relative to the file, which has no address here.
    return false;
  }
}

/** Locks the embedded pages and drops the links that are not plain addresses. */
export function makeDocxSafe(rendered: HTMLElement) {
  for (const box of rendered.querySelectorAll(`[${PLACEHOLDER}]`)) {
    const html = (box as Element & { srcdoc?: unknown }).srcdoc;
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", "");
    frame.srcdoc = LOCKED_PAGE_POLICY + (typeof html === "string" ? html : "");
    box.replaceWith(frame);
  }
  for (const link of rendered.querySelectorAll("[href]")) {
    const href = link.getAttribute("href") ?? "";
    if (!isSafeLink(href)) link.removeAttribute("href");
    else if (!href.startsWith("#")) {
      link.setAttribute("rel", "noopener noreferrer");
    }
  }
}
