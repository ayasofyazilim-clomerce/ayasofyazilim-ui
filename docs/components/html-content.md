# HtmlContent

Shows HTML from a source you don't control, such as rich text from an API, sanitized with
[DOMPurify](https://github.com/cure53/DOMPurify), in prose styles from the theme's tokens.

```tsx
import { HtmlContent } from "@ayasofyazilim-clomerce/ui/custom/html-content";
import { Skeleton } from "@ayasofyazilim-clomerce/ui/components/skeleton";

<HtmlContent
  html={revision.content}
  aria-label="Revision text"
  fallback={<Skeleton className="h-40 w-full" />}
/>;
```

## What it keeps

Safe HTML only: headings, paragraphs, lists, links, quotes, code, tables, images and the like. It removes:

- scripts, event handlers (`onclick`, `onerror` …) and `javascript:` links (DOMPurify's defaults);
- SVG and MathML;
- forms and their fields, `<style>`, and the `style`, `class` and `id` attributes, so the content can't restyle the
  page, pose as its controls or clash with its ids.

Links open in a new tab with `rel="noopener noreferrer"`, except links within the content (`#section`). Pass
`linksInNewTab={false}` to keep every link in the page.

## On the server

DOMPurify needs a DOM, and without one it returns its input unchanged. So `HtmlContent` sanitizes and shows the
HTML only in the browser, once it has mounted. The server render and the first render while hydrating show
`fallback` (nothing by default), and the text appears just after hydration. Pass a skeleton as `fallback` so the
page doesn't jump.

## Props

| Prop | Type | Default | What |
| --- | --- | --- | --- |
| `html` | `string` | | the HTML to show; it is sanitized first |
| `fallback` | `ReactNode` | nothing | shown on the server render and until the HTML is sanitized |
| `linksInNewTab` | `boolean` | `true` | opens links in a new tab, except `#section` links |
| `unstyled` | `boolean` | `false` | leaves out the prose styles |

Other props (`className`, `aria-label`, `role` …) go to the `div`. The element has `data-slot="html-content"`, and
`data-pending="true"` while it shows the fallback.

## Also exported

- `sanitizeHtml(html, { linksInNewTab })`: the same sanitizing, for your own use. It returns `undefined` where there
  is no DOM.
- `htmlContentClassName`: the prose styles, so a rich text editor can give its content the same look.

Both come from a client module (`"use client"`), so use them in client components. A server component that
imports them gets client references, not the function and the string.

DOMPurify runs on an instance of its own: settings or hooks your app gives its own DOMPurify are not changed.

## Texts

None: the component shows only the content and the `fallback` you pass. Name the content with `aria-label` (and a
`role` such as `region`) when the page has several.

## Accessibility

- The content's own headings and lists keep their meaning; start its headings below the page's own (the API's text
  often starts at `h1`, so check what it sends).
- Links that open a new tab are marked with `target="_blank"`; screen readers announce it.
