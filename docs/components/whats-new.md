# WhatsNew

`WhatsNew` from `@ayasofyazilim-clomerce/ui/custom/whats-new` shows an app's users what changed: the entries under each
version, newest first, each with its line and, when given, its kind (new, improved, fixed) and the part of the app it
is about. Entries that are live but in no release yet come first, under "Next version". It can mark the entries a user
has not read.

It holds no state and knows nothing about where the entries come from. The app keeps them in a typed file, writes their
words for the reader, and stores what was read. The helpers that group, count and check them are in
`@ayasofyazilim-clomerce/ui/lib/whats-new`, a module without `"use client"`, so the app's tests, scripts and server
pages can call them. Built on the [Timeline](timeline.md) parts.

## When to use

- A "What's new" page or a Home page section that lists what each release brought.
- Announcements to the users of one app, grouped by version.
- Not for a change history of a record (use [ChangeList](change-list.md)) or a feed of dated events (use `Timeline`).

## The app's entries file

Versions are plain strings. An entry's `version` names a release, or is `"next"` (`WHATS_NEW_NEXT`) until a release
names it. A release PR adds its version at the top of the releases and moves the `"next"` entries under it.

```ts
// whats-new-entries.ts
import type {
  WhatsNewItem,
  WhatsNewKind,
  WhatsNewRelease,
} from "@ayasofyazilim-clomerce/ui/lib/whats-new";

/** Newest first. */
export const RELEASES = [
  { version: "1.1.0", date: "2026-12-18" },
  { version: "1.0.0", date: "2026-12-11" },
] as const satisfies readonly WhatsNewRelease[];

export type Entry = WhatsNewItem & {
  version: (typeof RELEASES)[number]["version"] | "next";
  kind: WhatsNewKind;
  /** The part of the app it is about; its word is in the app's translations. */
  area: "lists" | "reports" | "settings";
};

/** Newest first. Each id names its line in the app's translations. */
export const WHATS_NEW: readonly Entry[] = [
  { id: "listSearch", version: "next", kind: "improved", area: "lists" },
  { id: "reportExport", version: "1.1.0", kind: "new", area: "reports" },
  { id: "dateFormat", version: "1.0.0", kind: "new", area: "settings" },
];
```

The app's test can check that its package version is the newest release with an entry:

```ts
import { latestWhatsNewVersion } from "@ayasofyazilim-clomerce/ui/lib/whats-new";
import packageJson from "../package.json";
import { RELEASES, WHATS_NEW } from "../src/whats-new-entries";

it("starts at the app's version", () => {
  expect(packageJson.version).toBe(latestWhatsNewVersion(WHATS_NEW, RELEASES));
});
```

## Example

On a server page, write each entry's words for the reader and pass them with the releases:

```tsx
import { WhatsNew } from "@ayasofyazilim-clomerce/ui/custom/whats-new";
import { RELEASES, WHATS_NEW } from "./whats-new-entries";

export default async function Home({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  const t = await getTranslations(lang); // the app's own

  return (
    <WhatsNew
      className="mx-auto w-full max-w-3xl"
      entries={WHATS_NEW.map((entry) => ({
        ...entry,
        title: t[`Entry.${entry.id}`],
        area: t[`Area.${entry.area}`],
      }))}
      headingLevel={1}
      labels={{
        title: t.Title,
        description: t.Description,
        version: t["Version{0}"],
        next: t.NextVersion,
        nextNote: t.NextVersionNote,
        kinds: { new: t["Kind.new"], improved: t["Kind.improved"], fixed: t["Kind.fixed"] },
      }}
      locale={lang}
      releases={RELEASES}
    />
  );
}
```

The props are plain data, so a server page renders it as it is. Only `onRead` is a function; pass it from a client
component (below).

## Read state

Leave `readIds` out and the list keeps no read state: no badges, no button. Give it and every entry whose id is not in
it gets an "Unread" badge. Give `onRead` too and a "Mark all as read" button calls it with the id of every entry in the
list. Add them to the stored `readIds`; do not replace them. A list that shows only some entries (the latest version on
a home page, say) reports only those, so replacing the stored ids with them makes every other entry unread again. Where
the ids live is the app's choice: the browser's storage, or the user's profile on the server.

On a user's first visit nothing is stored yet, and with no ids every entry ever written shows as unread. Seed the ids
then with every entry the app has (its entries file, not only what one list shows), so only what comes later is new to
that user. Leave the seed out if a new user should see the whole history as new.

```tsx
"use client";

import * as React from "react";
import { WhatsNew, type WhatsNewProps } from "@ayasofyazilim-clomerce/ui/custom/whats-new";
import { WHATS_NEW } from "./whats-new-entries";

const KEY = "whats-new-read";

export function WhatsNewWithReadState(props: Omit<WhatsNewProps, "readIds" | "onRead">) {
  // Read after the first render, so the server's HTML and the first client render match.
  const [readIds, setReadIds] = React.useState<string[]>();
  React.useEffect(() => {
    const stored = localStorage.getItem(KEY);
    if (stored === null) {
      // A first visit: what is there already counts as read.
      const seed = WHATS_NEW.map((entry) => entry.id);
      localStorage.setItem(KEY, JSON.stringify(seed));
      setReadIds(seed);
    } else {
      setReadIds(JSON.parse(stored));
    }
  }, []);

  return (
    <WhatsNew
      {...props}
      onRead={(ids) => {
        // Merge, never replace: a list that shows some entries reports only those.
        const merged = [...new Set([...(readIds ?? []), ...ids])];
        localStorage.setItem(KEY, JSON.stringify(merged));
        setReadIds(merged);
      }}
      readIds={readIds}
    />
  );
}
```

For a count on the app's own link or button, `unreadWhatsNew(entries, readIds, releases).length`, with the same
`releases` as the list. Then only the entries the list shows are counted: an entry it leaves out (a typo in its
`version`) is never in what "Mark all as read" reports, and without `releases` it would keep the count above zero for
good.

## Props

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `entries` | `readonly WhatsNewEntry[]` | none | Newest first; they keep their order within a version. |
| `releases` | `readonly WhatsNewRelease[]` | none | Newest first. A version with no entries is left out. |
| `labels` | `WhatsNewLabelsInput` | English | See below. Pass only what you translate. |
| `locale` | `string` | `"en"` | The locale a release's day is written in, such as `"tr"`. |
| `headingLevel` | `1 \| 2 \| 3 \| 4 \| 5` | `2` | The list's heading; each version's heading is one level below. |
| `readIds` | `readonly string[]` | none | The ids the user has read. Without it there is no read state. |
| `onRead` | `(ids: string[]) => void` | none | Called by "Mark all as read" with every listed entry's id. Merge them into the stored ids. |
| other | `section` attributes | | `className`, `data-*` and the rest land on the root. |

An entry (`WhatsNewEntry`):

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `string` | Unique in the list; the read state keys on it. |
| `version` | `string` | A release's `version`, or `"next"`. An entry of any other version is left out. |
| `kind` | `"new" \| "improved" \| "fixed"` | Optional. Sets the colour, the icon and the chip, and is counted next to the version's heading. Any other value (from untyped JSON) looks like no kind. |
| `title` | `ReactNode` | The line. Text or inline nodes such as a link; an HTML string is shown as text, never parsed. |
| `body` | `ReactNode` | Optional, under the line. |
| `area` | `ReactNode` | Optional. The part of the app it is about, shown as a grey chip. |

A release (`WhatsNewRelease`): `version` (`"1.1.0"`) and `date`, a calendar day `YYYY-MM-DD`, shown as that day in every
time zone ("December 18, 2026").

## Labels

Every label is optional; the defaults are English.

| Label | Default |
| --- | --- |
| `title` | `What's new` |
| `description` | `What changed in each version, newest first.` (an empty text leaves the line out) |
| `version` | `Version {0}` (`{0}` is the version) |
| `next` | `Next version` |
| `nextNote` | `Already live; listed under a version number when it is released.` |
| `summary` | `Changes by kind` (names the counts next to a version's heading, for screen readers) |
| `empty` | `Nothing new yet.` |
| `unread` | `Unread` |
| `markAllRead` | `Mark all as read` |
| `kinds` | `{ new: "New", improved: "Improved", fixed: "Fixed" }` |

## Helpers

From `@ayasofyazilim-clomerce/ui/lib/whats-new` (no `"use client"`, nothing imported at runtime):

| Export | What it does |
| --- | --- |
| `groupWhatsNew(entries, releases)` | The entries under their version: `"next"` first, then each release with its `date`. Empty versions and entries of unknown versions are left out. Keeps the app's own entry type. |
| `countWhatsNewKinds(entries)` | `{ new, improved, fixed }` counts. An entry with no kind, or one of another kind, is not counted. |
| `latestWhatsNewVersion(entries, releases)` | The newest release with an entry, or `undefined`. |
| `unreadWhatsNew(entries, readIds, releases?)` | The entries whose id is not in `readIds`, in their order. With `releases` (the same as the list's), only the entries the list shows. |
| `WHATS_NEW_NEXT`, `WHATS_NEW_KINDS` | `"next"`, and the kinds in the order they are counted. |
| `WhatsNewItem`, `WhatsNewEntry`, `WhatsNewRelease`, `WhatsNewGroup`, `WhatsNewKind` | The types. `WhatsNewItem` is what the helpers need: `id`, `version`, `kind`. |

## Accessibility

- The list is a region named by its heading. Each version has a heading one level below, then its day in a `time`
  element (or the note for the next version).
- A version's entries are a `role="list"`. The indicator is decorative; the kind is said in words on the entry's chip.
- The counts next to a version's heading are a list named by `labels.summary`, read as "New: 2". It has
  `role="list"` set, since Safari's VoiceOver drops the role of a list styled without markers.
- "Mark all as read" is a real button. Once pressed, focus moves to the list's heading, since the button goes away when
  nothing is unread. The heading shows the focus ring when the keyboard pressed the button.
- Colours come from the theme's tokens (`success`, `info`, `warning`, `primary`, `card`, `muted-foreground`), so light
  and dark both work.

## Left out on purpose

- A trigger (a bell with a count that opens the list). Put the list in a `Sheet` or `ResponsiveSheet` and show
  `unreadWhatsNew(entries, readIds, releases).length` on the app's own button.
- Marking one entry read, or marking all read when the list is shown. The app decides when to call its own store.
- HTML entries. The words are text or React nodes.
- Release notes in Markdown for a GitHub Release. They depend on how the app writes its words; build them in the app's
  script from `groupWhatsNew` or its own entries.
- Kinds other than new, improved and fixed. An entry may have none.

## Common mistakes

- Passing the app's translation keys as `title`. Write the words for the reader first; the list shows what it gets.
- Listing releases oldest first. Both `releases` and `latestWhatsNewVersion` expect newest first.
- A release `date` with a time (`2026-12-18T23:00:00-05:00`). It is read in UTC and can show the next day; pass the
  calendar day.
- Reusing an entry `id`. It is a React key and the read state's key.
