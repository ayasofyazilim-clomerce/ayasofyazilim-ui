# Breadcrumbs

The breadcrumb trail of an app shell, built from the nav and the path, and a way for a page to name its own segment (a record's name for its id). Two modules:

- `@ayasofyazilim-clomerce/ui/custom/app-shell/breadcrumb-trail`: pure, no `"use client"`. Exports `breadcrumbTrail`, `isGuidSegment` and the type `BreadcrumbSegmentTitle`. A Server Component can import it.
- `@ayasofyazilim-clomerce/ui/custom/app-shell/breadcrumbs`: client. Exports `BreadcrumbsProvider`, `useBreadcrumbs` and `BreadcrumbTitle`.

The trail is passed to AppShell's `breadcrumbs` prop, which does not change.

## Minimal example

```tsx
"use client";

import { AppShell } from "@ayasofyazilim-clomerce/ui/custom/app-shell";
import {
  BreadcrumbsProvider,
  useBreadcrumbs,
} from "@ayasofyazilim-clomerce/ui/custom/app-shell/breadcrumbs";

function Shell({ nav, lang, children }) {
  return (
    <BreadcrumbsProvider
      nav={nav}
      rootPath={`/${lang}`}
      segmentLabels={{ orders: "Orders", ops: "Operations" }}
      itemPath={(item) => item.href ?? `/${lang}/${item.id}`}
      labels={{ home: "Home" }}
    >
      <ShellWithTrail nav={nav}>{children}</ShellWithTrail>
    </BreadcrumbsProvider>
  );
}

function ShellWithTrail({ nav, children }) {
  const { breadcrumbs } = useBreadcrumbs();
  return (
    <AppShell nav={nav} brand={null} userMenu={null} breadcrumbs={breadcrumbs}>
      {children}
    </AppShell>
  );
}
```

`rootPath` is the path the trail starts below, here a locale such as `/en`; Home links there. `segmentLabels` translates a segment, and a segment without one is shown as it is. `itemPath` gives the page a nav entry stands for; the default is `item.href`, and a folder with no `href` is matched only when `itemPath` gives it a path.

## Naming a segment

`BreadcrumbTitle` is rendered by a page or a layout, and it renders nothing. It may be a Server Component:

```tsx
import { BreadcrumbTitle } from "@ayasofyazilim-clomerce/ui/custom/app-shell/breadcrumbs";

export default async function Layout({ params, children }) {
  const { id } = await params;
  const record = await loadRecord(id);
  return (
    <>
      <BreadcrumbTitle segment={id} title={record.name} />
      {children}
    </>
  );
}
```

`segment` is the path segment to name, `title` the text, and `href` (optional) the link for that crumb. The title is kept for as long as the provider is mounted, so a child page keeps the name.

## Common mistakes

- Importing `breadcrumbTrail` from the `breadcrumbs` module on the server. That module is `"use client"`; import the pure function from `breadcrumb-trail` instead.
- Passing an `itemPath` that is a new function on every render. The trail is recomputed each time it changes. Define `itemPath` once, outside the component, or memoise it.
- Expecting a title to be forgotten when the page unmounts. Titles last while the provider is mounted, so a title set on one record's page still applies to other pages with the same segment.
