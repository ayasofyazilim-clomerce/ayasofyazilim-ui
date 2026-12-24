/**
 * A Word file is somebody else's content. `docx-preview` shows two parts of it
 * as they are: links, whatever their address, and embedded web pages, in a
 * frame that belongs to the app. Both could run the file's own scripts with the
 * rights of the signed-in person.
 */

type DocxElement = { tagName: string; [prop: string]: unknown };
type CreateNode = (element: DocxElement | Node | string) => Node;

/** Marks where an embedded page goes until its frame is made. */
export const PLACEHOLDER = "data-docx-embedded";

/**
 * What goes before the HTML of somebody else's page in an `<iframe sandbox="">`:
 * no scripts, no forms and no requests, only what the file itself carries.
 */
export const LOCKED_PAGE_POLICY =
  "<!doctype html><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'\">";

/**
 * Cleans the HTML of such a page. The policy alone does not stop
 * `<link rel="preconnect">`, which connects to an address. Nothing is returned when
 * DOMPurify does not work here: it would give its input back as it is.
 */
export async function loadPageCleaner(): Promise<
  ((html: string) => string) | undefined
> {
  const { default: DOMPurify } = await import("dompurify");
  // One of our own: on the shared one, an app's `setConfig()` undoes our options.
  const purify = DOMPurify(window);
  if (!purify.isSupported) return undefined;
  purify.addHook("beforeSanitizeElements", (node) => {
    // Word writes its sheets in `<!-- -->`, and DOMPurify drops such a sheet whole.
    if (node.nodeName.toLowerCase() === "style" && node.textContent) {
      node.textContent = node.textContent.replace(/<!--|-->/g, "");
    }
  });
  return (html) =>
    purify.sanitize(html, {
      WHOLE_DOCUMENT: true,
      FORBID_TAGS: ["template", "form"],
      FORBID_ATTR: ["href", "xlink:href", "action", "ping"],
    });
}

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

/**
 * The full address of a link, or nothing when it is not a plain one. Read by the
 * browser's own parser, so `java\nscript:` is seen as what it is.
 */
function safeAddress(href: string, prefix: string): string | undefined {
  if (href.startsWith("#")) {
    return `#${encodeURIComponent(prefix + href.slice(1))}`;
  }
  try {
    const url = new URL(href);
    return LINK_PROTOCOLS.includes(url.protocol) ? url.href : undefined;
  } catch {
    // Relative to the file, which has no address here.
    return undefined;
  }
}

/**
 * Locks the embedded pages and drops the links that are not plain addresses. The ids in
 * the document start with `prefix`. Without `cleanPage`, embedded pages stay empty.
 */
export function makeDocxSafe(
  rendered: ParentNode,
  prefix: string,
  cleanPage: ((html: string) => string) | undefined
) {
  for (const box of rendered.querySelectorAll(`[${PLACEHOLDER}]`)) {
    const html = (box as Element & { srcdoc?: unknown }).srcdoc;
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", "");
    frame.srcdoc =
      LOCKED_PAGE_POLICY +
      (typeof html === "string" && cleanPage ? cleanPage(html) : "");
    box.replaceWith(frame);
  }
  // Links only: an older kind of picture is an SVG `<image href="data:…">`.
  for (const link of rendered.querySelectorAll("a[href]")) {
    const address = safeAddress(link.getAttribute("href") ?? "", prefix);
    if (address === undefined) {
      link.removeAttribute("href");
      continue;
    }
    // Written back in full: a page reads `https:logout` as its own address.
    link.setAttribute("href", address);
    if (!address.startsWith("#")) link.setAttribute("rel", "noopener noreferrer");
  }
}
