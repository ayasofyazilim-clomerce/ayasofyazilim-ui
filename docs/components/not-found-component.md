# NotFoundComponent

`NotFoundComponent` from `@ayasofyazilim-clomerce/ui/custom/not-found-component` fills a page area with "Not found": an icon, a title, a description and a "Go home" link. It is not a client module, so a server component can return it and it is part of the server HTML. It is built on `Empty`, and the client components it renders (`next/link`, the lucide icons) are hydrated as usual.

## When to use

- A record that does not exist (or that the user may not see), inside the app's frame: the page returns `<NotFoundComponent />` instead of its content.
- In a route's `not-found.tsx` that renders inside a layout.
- Not for an unknown address as a whole page; use `AwesomeNotFound` (`custom/awesome-not-found`), the full-screen, animated 404.

A page returning this view, instead of calling Next's `notFound()`, matters once the response has started streaming (a layout above it has rendered): a `notFound()` thrown after that point is rendered only in the browser, after hydration, while the returned view is in the first HTML.

## Minimal example

```tsx
import { NotFoundComponent } from "@ayasofyazilim-clomerce/ui/custom/not-found-component";

// In a server component:
if (response.status === 404) {
  return (
    <NotFoundComponent
      homeHref={`/${lang}`}
      labels={{
        title: t["NotFound.Title"],
        description: t["NotFound.Description"],
        goHome: t.GoHome,
      }}
    />
  );
}
```

## Props

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `labels` | `NotFoundComponentLabels` | English | `title`, `description`, `goHome`. A label passed as `undefined` keeps its default. |
| `homeHref` | `string` | `"/"` | The "Go home" link. |
| `showHomeButton` | `boolean` | `true` | Shows the "Go home" link. |
| `icon` | `ReactNode` | a "search" icon | Replaces the icon. An element (`<FileX />`), so a server component can pass it. |
| `className` | `string` | none | Merged onto the outer `section`. |

`DEFAULT_NOT_FOUND_COMPONENT_LABELS`: `title` "Not found", `description` "What you are looking for does not exist or was removed.", `goHome` "Go home".

The link has `data-testid="not-found-go-home"` for end-to-end tests.

## Common mistakes

- Using it for a whole unknown address. It is sized for an area (`min-h-96`), not the viewport; use `AwesomeNotFound`.
- Passing an icon component (`icon={FileX}`) instead of an element (`icon={<FileX />}`).
