"use client";

import * as React from "react";
import DOMPurify, { type Config } from "dompurify";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";

/**
 * Shows HTML from a source you don't control (rich text from an API, say),
 * sanitized with DOMPurify, in the library's prose styles.
 *
 * DOMPurify needs a DOM. Without one, as on the server, it can't clean
 * anything, and returns its input unchanged. So the HTML is sanitized and
 * shown only in the browser, after the component mounts; the server render
 * shows `fallback` instead. The content therefore appears just after
 * hydration.
 */

/**
 * The prose styles of HTML content, from the theme's tokens: headings,
 * paragraphs, lists, links, quotes, code, tables and images. A rich text
 * editor can give its content the same classes, so text looks the same while
 * it is edited and when it is read.
 */
export const htmlContentClassName = [
  "text-sm leading-relaxed text-foreground break-words",
  "[&>:first-child]:mt-0 [&>:last-child]:mb-0",
  "[&_h1]:mt-6 [&_h1]:mb-3 [&_h1]:text-xl [&_h1]:font-semibold",
  "[&_h2]:mt-5 [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-semibold",
  "[&_h3]:mt-4 [&_h3]:mb-2 [&_h3]:text-base [&_h3]:font-semibold",
  "[&_h4]:mt-3 [&_h4]:mb-1 [&_h4]:font-semibold",
  "[&_p]:my-2",
  "[&_ul]:my-2 [&_ul]:list-disc [&_ul]:ps-6",
  "[&_ol]:my-2 [&_ol]:list-decimal [&_ol]:ps-6",
  "[&_li]:my-1",
  "[&_a]:text-primary [&_a]:underline [&_a]:underline-offset-4",
  "[&_blockquote]:my-3 [&_blockquote]:border-s-2 [&_blockquote]:ps-4 [&_blockquote]:text-muted-foreground",
  "[&_code]:rounded-sm [&_code]:bg-muted [&_code]:px-1 [&_code]:font-mono [&_code]:text-xs",
  "[&_pre]:my-3 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-muted [&_pre]:p-3",
  "[&_pre_code]:bg-transparent [&_pre_code]:p-0",
  "[&_hr]:my-4 [&_hr]:border-border",
  "[&_table]:my-3 [&_table]:w-full [&_table]:border-collapse",
  "[&_th]:border [&_th]:bg-muted [&_th]:px-2 [&_th]:py-1 [&_th]:text-start [&_th]:font-medium",
  "[&_td]:border [&_td]:px-2 [&_td]:py-1",
  "[&_img]:h-auto [&_img]:max-w-full",
].join(" ");

/**
 * What the sanitizer keeps: safe HTML only (no SVG or MathML), without
 * scripts, event handlers or `javascript:` links (DOMPurify's defaults), and
 * also without forms, inline styles, classes and ids, so the content can't
 * restyle the page, pose as its controls or clash with its ids.
 */
const CONFIG: Config = {
  USE_PROFILES: { html: true },
  FORBID_TAGS: [
    "style",
    "form",
    "input",
    "button",
    "select",
    "option",
    "textarea",
  ],
  FORBID_ATTR: ["style", "class", "id"],
};

type Purifier = ReturnType<typeof DOMPurify>;
let purifier: Purifier | undefined;

/** A DOMPurify of our own, so its settings never touch the app's. */
function getPurifier(): Purifier | undefined {
  if (typeof window === "undefined") return undefined;
  purifier ??= DOMPurify(window);
  return purifier.isSupported ? purifier : undefined;
}

export type SanitizeHtmlOptions = {
  /**
   * Opens every link in a new tab, except links within the content
   * (`#section`). Defaults to true.
   */
  linksInNewTab?: boolean;
};

/**
 * Sanitizes HTML with the component's rules. Returns `undefined` where there
 * is no DOM to sanitize with (on the server): never the input unchanged.
 * A link that opens a new tab always gets `rel="noopener noreferrer"`.
 */
export function sanitizeHtml(
  html: string,
  { linksInNewTab = true }: SanitizeHtmlOptions = {},
): string | undefined {
  const purify = getPurifier();
  if (!purify) return undefined;
  const fragment = purify.sanitize(html, {
    ...CONFIG,
    RETURN_DOM_FRAGMENT: true,
  });
  if (!fragment) return "";
  fragment.querySelectorAll("a").forEach((link) => {
    const href = link.getAttribute("href");
    // Links within the content (#section) stay in the page.
    if (linksInNewTab && href && !href.startsWith("#")) {
      link.setAttribute("target", "_blank");
    }
    if (link.hasAttribute("target")) {
      link.setAttribute("rel", "noopener noreferrer");
    }
  });
  const container = document.createElement("div");
  container.appendChild(fragment);
  return container.innerHTML;
}

const subscribe = () => () => {};
const onClient = () => true;
const onServer = () => false;

export type HtmlContentProps = Omit<
  React.ComponentProps<"div">,
  "children" | "dangerouslySetInnerHTML"
> & {
  /** The HTML to show. It is sanitized before it is shown. */
  html: string;
  /**
   * Shown on the server render and until the browser has sanitized the HTML,
   * such as a skeleton. Defaults to nothing.
   */
  fallback?: React.ReactNode;
  /** Opens every link in a new tab. Defaults to true. */
  linksInNewTab?: boolean;
  /** Leaves out the prose styles, for content you style yourself. */
  unstyled?: boolean;
};

/** HTML from a source you don't control, sanitized, in prose styles. */
function HtmlContent({
  html,
  fallback = null,
  linksInNewTab = true,
  unstyled = false,
  className,
  ...props
}: HtmlContentProps) {
  // False on the server and while hydrating, so both render the fallback.
  const mounted = React.useSyncExternalStore(subscribe, onClient, onServer);
  const clean = React.useMemo(
    () => (mounted ? sanitizeHtml(html, { linksInNewTab }) : undefined),
    [mounted, html, linksInNewTab],
  );
  const classes = cn(!unstyled && htmlContentClassName, className);

  if (clean === undefined) {
    return (
      <div
        data-slot="html-content"
        data-pending="true"
        className={classes}
        {...props}
      >
        {fallback}
      </div>
    );
  }
  return (
    <div
      data-slot="html-content"
      className={classes}
      {...props}
      dangerouslySetInnerHTML={{ __html: clean }}
    />
  );
}

export { HtmlContent };
