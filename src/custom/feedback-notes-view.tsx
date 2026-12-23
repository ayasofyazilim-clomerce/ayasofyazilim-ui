"use client";

import * as React from "react";
import { Badge } from "@ayasofyazilim-clomerce/ui/components/badge";
import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import { fillTemplate } from "@ayasofyazilim-clomerce/ui/lib/fill-template";
import {
  parsePageNotesText,
  type ParsedNoteKind,
  type ParsedPageNote,
  type ParsedPageNotes,
} from "@ayasofyazilim-clomerce/ui/lib/page-notes-text";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";

export interface FeedbackNotesViewLabels {
  /** Names the list of cards for screen readers. */
  notes: string;
  /** Above the map: `{0}` and `{1}` are the width and the height of the sender's window. */
  mapCaption: string;
  /** Next to the caption, the page the notes were made on: `{0}` is its address, as the sender's window had it. */
  page: string;
  /** Said when no note kept its place in the window, which is true of an item sent before notes did. */
  noMap: string;
  /** `{0}` is the numbers of the notes that were made on another page than the first note's. */
  otherPages: string;
  /** `{0}` is the numbers of the notes that have no place on the map. */
  notOnMap: string;
  /** Names a note for screen readers, before its words and on its "Show on page" link; `{0}` is its number. */
  note: string;
  /** On a card of a note made on another page: `{0}` is that page's address. */
  otherPage: string;
  /** The summary that folds the lines about where a note is and how to find it; `{0}` is how many lines there are. */
  howToFind: string;
  /** The link on a card, shown when the app gives `onShow`. */
  showOnPage: string;
  /** The text of a note's picture (its `alt`), and the start of its link's name; `{0}` is the note's number. */
  picture: string;
  /** Said after `picture` in the link's name: where the link goes. */
  openPicture: string;
  /** The kind of a note, from the token: the only word of a card that is not the sender's. It also names the kinds in the map's legend. */
  kinds: Record<ParsedNoteKind, string>;
  /** Under the map: how to read it. Drawn only with the map; an empty string draws nothing. */
  hint: string;
}

const DEFAULT_LABELS: FeedbackNotesViewLabels = {
  notes: "Notes on the page",
  mapCaption: "Where each note was in the window, {0} × {1}",
  page: "Page: {0}",
  noMap:
    "No page map: this item was sent before notes kept their place in the window.",
  otherPages: "Made on other pages, so not on the map: {0}",
  notOnMap: "Not on the map: {0}",
  note: "Note {0}",
  otherPage: "Made on another page: {0}",
  howToFind: "How to find it ({0})",
  showOnPage: "Show on page ›",
  picture: "The picture sent with note {0}",
  openPicture: "Opens larger in a new tab",
  kinds: { element: "Element", text: "Text", area: "Area" },
  hint: "Point at a card or a box: both light up. Boxes only, never a picture of the page.",
};

/** A badge's colour tells the kind of a note apart at a glance; the word is in the badge too. */
const KIND_BADGE: Record<ParsedNoteKind, "info" | "success" | "warning"> = {
  element: "info",
  text: "success",
  area: "warning",
};

/** The kinds in the order the legend names them. */
const KIND_ORDER: readonly ParsedNoteKind[] = ["element", "text", "area"];

/**
 * What a kind looks like on the map and on a card's number, the same three colours as the badge. A status token on its
 * own is too pale for a thin outline or a small number on a light page, so what has to be seen is the token mixed with the
 * theme's foreground: the share of the token is low enough to keep an outline at 3:1 against the frame and a number
 * at 4.5:1 against its disc, in light and in dark, with a margin (a test checks it). The fill stays the plain token, as a tint. Every
 * class is written out in full, because Tailwind finds classes only when they are.
 */
interface KindStyle {
  /** A box at rest, and the legend's swatch. */
  box: string;
  /** A box that is hovered, focused through its card or selected. */
  lit: string;
  /** The number, on the map and on the card. */
  number: string;
}

const KIND_STYLE: Record<ParsedNoteKind, KindStyle> = {
  element: {
    box: "border-solid border-[color-mix(in_oklab,var(--info)_80%,var(--foreground))] bg-info/10",
    lit: "bg-info/25 ring-2 ring-[color-mix(in_oklab,var(--info)_80%,var(--foreground))]",
    number:
      "bg-[color-mix(in_oklab,var(--info)_80%,var(--foreground))] text-background",
  },
  text: {
    box: "border-solid border-[color-mix(in_oklab,var(--success)_80%,var(--foreground))] bg-success/10",
    lit: "bg-success/25 ring-2 ring-[color-mix(in_oklab,var(--success)_80%,var(--foreground))]",
    number:
      "bg-[color-mix(in_oklab,var(--success)_80%,var(--foreground))] text-background",
  },
  area: {
    box: "border-dashed border-[color-mix(in_oklab,var(--warning)_65%,var(--foreground))] bg-warning/15",
    lit: "bg-warning/25 ring-2 ring-[color-mix(in_oklab,var(--warning)_65%,var(--foreground))]",
    number:
      "bg-[color-mix(in_oklab,var(--warning)_65%,var(--foreground))] text-background",
  },
};

/** A note with no kind (an item sent before notes kept their place) keeps the theme's primary colour. */
const NO_KIND_STYLE: KindStyle = {
  box: "border-solid border-primary/70 bg-primary/5",
  lit: "border-primary bg-primary/20 ring-2 ring-primary/40",
  number: "bg-primary text-primary-foreground",
};

/** A kind this version does not know (plain JavaScript, or data from a server) is drawn like no kind, not left out. */
const kindStyle = (kind: ParsedNoteKind | null): KindStyle =>
  (kind && KIND_STYLE[kind]) || NO_KIND_STYLE;

export type FeedbackNotesViewLabelsInput = Partial<
  Omit<FeedbackNotesViewLabels, "kinds">
> & { kinds?: Partial<FeedbackNotesViewLabels["kinds"]> };

/**
 * A picture sent with the item, for `pictures`: a note that names it shows it. Plain data, so a Server Component can pass
 * it. Both addresses are the app's; the view fetches neither.
 */
export interface FeedbackNotesViewPicture {
  /** The file's name, as a note's `picture:` line has it (`screenshot-20261219-101540.png`). An empty name matches none. */
  name: string;
  /** The thumbnail: the `src` of its `<img>`. An `http(s):`, `blob:`, `data:` or relative address. */
  src: string;
  /**
   * Where the thumbnail's link goes, in a new tab: the full picture. An `http(s):`, `blob:` or relative address (`//host/…`
   * is relative too, and another host); never `data:`, so a `data:` `src` needs an `href` of its own. Default: `src`.
   * A raster picture only: an SVG opened as a page of the app's origin runs its scripts there.
   */
  href?: string;
  /** The thumbnail's text, and the start of its link's name. Default: `labels.picture` with the note's number. */
  alt?: string;
}

export interface FeedbackNotesViewProps {
  /**
   * The text of the item, as sent. The view reads its last block of notes with `parsePageNotesText` and draws nothing
   * when it holds none. Ignored when `notes` is given.
   */
  text?: string;
  /** Notes already read, so an app that has parsed the text (to decide where to put the view) parses it once. */
  notes?: ParsedPageNotes | null;
  /** Replaces any of the English labels. */
  labels?: FeedbackNotesViewLabelsInput;
  /**
   * The number of the selected note, which both its card and its box show. Give it to control the selection; leave it
   * out and the view keeps the selection itself.
   */
  selected?: number | null;
  /** A card or a box was pressed: the note's number, or `null` when the selected one was pressed again. */
  onSelect?: (n: number | null) => void;
  /**
   * Shows a "Show on page" link on the cards (see `canShow` for which). The view does not open anything: the app decides
   * whether the note can be shown and how.
   */
  onShow?: (note: ParsedPageNote) => void;
  /**
   * Which cards get the "Show on page" link, when `onShow` is given. The view cannot know the address the item was sent
   * from, the app can: `(note) => (note.path ?? notes.path) === sentFrom`. Default: the notes made on the page of the
   * block's first note (the ones with no `path` of their own).
   */
  canShow?: (note: ParsedPageNote) => boolean;
  /**
   * The pictures sent with the item (its raster image files), by name. A note whose last line names one
   * (`picture: screenshot-20261219-101540.png`) shows it as a thumbnail on its card, linking to the full picture in a
   * new tab; a note that names none keeps the line as text. The first picture with a name wins. One whose address has
   * another scheme than `FeedbackNotesViewPicture` allows is not used: the line stays text. Build it from the item's own
   * files, never from the names in the notes: the sender wrote those.
   */
  pictures?: readonly FeedbackNotesViewPicture[];
  className?: string;
}

/** The keys an app set, without the ones it passed as `undefined`: those keep their English default. */
function defined<T extends object>(values: T) {
  return Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== undefined),
  ) as { [K in keyof T]?: Exclude<T[K], undefined> };
}

/** The map is at most this tall, in pixels; a narrow window is drawn narrower, not taller. */
const MAP_MAX_HEIGHT = 240;

/** Between the parts of a line: the shortest level puts ` · picture: <name>` at the end of a note's only line. */
const PART_SEPARATOR = " \u00b7 ";
/** Between the word for "picture" (the sender's translation, so it is not read) and the name. */
const NAME_SEPARATOR = ": ";

/** The schemes a picture's link may have. A relative address reads as the page's own scheme. */
const LINK_SCHEMES: ReadonlySet<string> = new Set(["http:", "https:", "blob:"]);
/** The schemes a thumbnail may have: also `data:`, because an `<img>` runs nothing. */
const IMAGE_SCHEMES: ReadonlySet<string> = new Set([...LINK_SCHEMES, "data:"]);
/** Only for reading the scheme of a relative address: it is never fetched. */
const RELATIVE_BASE = "https://relative.invalid/";

/**
 * Whether an address has one of the schemes, read the way the browser reads it (`URL` takes out the tabs, line breaks
 * and leading spaces that would hide a `javascript:`). An empty address would be the page itself, so it is none.
 */
function hasScheme(url: unknown, schemes: ReadonlySet<string>): url is string {
  if (typeof url !== "string" || url.trim() === "") return false;
  try {
    return schemes.has(new URL(url, RELATIVE_BASE).protocol);
  } catch {
    return false;
  }
}

/**
 * Where a picture's name may be in a note's last line, last first: after the line's last ` · ` (the shortest level),
 * then the whole line (a line of its own at the other levels). The word before `: ` is the sender's translation of
 * "picture" (`PageNotesWords.picture`) and is not read; that word must not hold ` · ` or `: `, or the name is not found.
 * Two places at most, so a long line costs two lookups.
 */
function pictureParts(line: string): { start: number; name: string }[] {
  const dot = line.lastIndexOf(PART_SEPARATOR);
  const starts = dot === -1 ? [0] : [dot + PART_SEPARATOR.length, 0];
  const parts: { start: number; name: string }[] = [];
  for (const start of starts) {
    const colon = line.indexOf(NAME_SEPARATOR, start);
    if (colon <= start) continue;
    if (line.slice(start, colon).includes(PART_SEPARATOR)) continue;
    const name = line.slice(colon + NAME_SEPARATOR.length);
    if (name !== "") parts.push({ start, name });
  }
  return parts;
}

/** A picture the view will show: its addresses checked, `alt` only when the app gave one. */
interface ShownPicture {
  src: string;
  href: string;
  alt: string | null;
}

/**
 * The app's pictures by name. Each value is read once, so the one that is checked is the one that is used. The first
 * picture with a name wins, even when its address is not used (`null`: its name then shows no picture); an empty name,
 * or a name that is no string, is left out.
 */
function indexPictures(
  pictures: readonly FeedbackNotesViewPicture[] | undefined,
): Map<string, ShownPicture | null> {
  const index = new Map<string, ShownPicture | null>();
  for (const picture of pictures ?? []) {
    if (!picture || typeof picture !== "object") continue;
    // Read as `unknown`: plain JavaScript, or data from a server, may give anything.
    const name: unknown = picture.name;
    if (typeof name !== "string" || name === "" || index.has(name)) continue;
    const src: unknown = picture.src;
    const link: unknown = picture.href;
    const alt: unknown = picture.alt;
    const href = link ?? src;
    index.set(
      name,
      hasScheme(src, IMAGE_SCHEMES) && hasScheme(href, LINK_SCHEMES)
        ? {
            src,
            href,
            alt: typeof alt === "string" && alt.trim() !== "" ? alt : null,
          }
        : null,
    );
  }
  return index;
}

/**
 * The picture a note names, when the app has it, and the note's lines without the part that named it. The writer puts a
 * note's picture last, so only its last line is looked at. `null` (the lines stay as they are) when there are no
 * pictures, none has the name, or the one that has it has an address the view does not use.
 */
function pictureOf(
  lines: readonly string[],
  pictures: ReadonlyMap<string, ShownPicture | null>,
): { lines: string[]; picture: ShownPicture } | null {
  const last = lines[lines.length - 1];
  if (pictures.size === 0 || last === undefined) return null;
  for (const { start, name } of pictureParts(last)) {
    const picture = pictures.get(name);
    if (!picture) continue;
    const kept = lines.slice(0, -1);
    if (start > 0) kept.push(last.slice(0, start - PART_SEPARATOR.length));
    return { lines: kept, picture };
  }
  return null;
}

interface Placed {
  index: number;
  /** Where the box is in the frame, in percent of the frame. */
  left: number;
  top: number;
  width: number;
  height: number;
  /** Its area in window pixels: the larger boxes are drawn first, so a small one is not hidden under a large one. */
  area: number;
}

/** The part of each note's box that is inside the frame; a note with none (no box, or all of it outside) is left out. */
function placeNotes(
  notes: readonly ParsedPageNote[],
  frame: { w: number; h: number } | null,
): Placed[] {
  if (!frame) return [];
  const placed: Placed[] = [];
  notes.forEach((note, index) => {
    if (note.path !== null || !note.box) return;
    const left = Math.max(0, note.box.x);
    const top = Math.max(0, note.box.y);
    const right = Math.min(frame.w, note.box.x + note.box.w);
    const bottom = Math.min(frame.h, note.box.y + note.box.h);
    if (right <= left || bottom <= top) return;
    placed.push({
      index,
      left: (left / frame.w) * 100,
      top: (top / frame.h) * 100,
      width: ((right - left) / frame.w) * 100,
      height: ((bottom - top) / frame.h) * 100,
      area: (right - left) * (bottom - top),
    });
  });
  return placed.sort((a, b) => b.area - a.area);
}

function NumberBadge({
  n,
  kind,
  className,
}: {
  n: number;
  kind: ParsedNoteKind | null;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-5 shrink-0 items-center justify-center rounded-full text-xs leading-none font-medium",
        kindStyle(kind).number,
        className,
      )}
    >
      {n}
    </span>
  );
}

/**
 * The notes of a feedback item, read from its text: a card for each note and a to-scale sketch of the sender's window with
 * each note's box, numbered like the cards. Pointing at a card lights up its box and the other way round; so does moving
 * focus to a card.
 *
 * It takes the text (or the notes `parsePageNotesText` read) and its labels as props, fetches nothing and knows no
 * backend. Every string in it was written by whoever sent the feedback, so every string is drawn as text: no HTML, and no
 * link made of anything the sender wrote. A note's picture is shown only when the app's `pictures` has a picture of its
 * name: the addresses are the app's. It draws nothing for a text that holds no notes: show that text as it is.
 */
function FeedbackNotesView({
  text,
  notes: notesProp,
  labels: labelsProp,
  selected: selectedProp,
  onSelect,
  onShow,
  canShow,
  pictures,
  className,
}: FeedbackNotesViewProps) {
  const labels: FeedbackNotesViewLabels = {
    ...DEFAULT_LABELS,
    ...defined(labelsProp ?? {}),
    kinds: { ...DEFAULT_LABELS.kinds, ...defined(labelsProp?.kinds ?? {}) },
  };
  // Read once per array the app gives, not on every render (pointing at a card renders the view again).
  const pictureIndex = React.useMemo(() => indexPictures(pictures), [pictures]);
  const parsed = React.useMemo(
    () =>
      notesProp !== undefined
        ? notesProp
        : text !== undefined
          ? parsePageNotesText(text)
          : null,
    [notesProp, text],
  );

  // The view's own selection belongs to the block it was made in: another item's text does not inherit it.
  const [own, setOwn] = React.useState<{ block: string; n: number } | null>(
    null,
  );
  const [active, setActive] = React.useState<number | null>(null);
  if (!parsed || parsed.notes.length === 0) return null;

  const ownSelected = own && own.block === parsed.block ? own.n : null;
  const selected = selectedProp !== undefined ? selectedProp : ownSelected;
  const selectedIndex =
    selected === null
      ? -1
      : parsed.notes.findIndex((note) => note.n === selected);
  const press = (n: number) => {
    const next = n === selected ? null : n;
    if (selectedProp === undefined) {
      setOwn(next === null ? null : { block: parsed.block, n: next });
    }
    onSelect?.(next);
  };
  const lit = (index: number) => index === active || index === selectedIndex;

  const hasKinds = parsed.notes.some((note) => note.kind !== null);
  const placed = placeNotes(parsed.notes, parsed.window);
  const placedIndexes = new Set(placed.map((item) => item.index));
  // The legend names the kinds that have a box on the map, and the hint is about the map's boxes: neither without a map.
  const frame = parsed.window;
  const showMap = frame !== null && placed.length > 0;
  const legend = KIND_ORDER.filter((kind) =>
    placed.some((item) => parsed.notes[item.index]?.kind === kind),
  );
  const numbers = (list: readonly ParsedPageNote[]) =>
    list.map((note) => note.n).join(", ");
  const elsewhere = parsed.notes.filter((note) => note.path !== null);
  const unplaced = parsed.notes.filter(
    (note, index) =>
      note.path === null && note.kind !== null && !placedIndexes.has(index),
  );

  const pointer = (index: number) => ({
    onMouseEnter: () => setActive(index),
    onMouseLeave: () => setActive(null),
  });
  // A card lights its box when focus is in it too; the boxes are for pointers and are never focused.
  const showOnPage = (note: ParsedPageNote) =>
    onShow !== undefined && (canShow ? canShow(note) : note.path === null);
  const hover = (index: number) => ({
    ...pointer(index),
    onFocus: () => setActive(index),
    onBlur: (event: React.FocusEvent<HTMLElement>) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
        setActive(null);
      }
    },
  });

  return (
    <div
      className={cn("flex min-w-0 flex-col gap-3", className)}
      data-slot="feedback-notes-view"
    >
      {hasKinds ? (
        <figure
          className="m-0 flex flex-col gap-1.5"
          data-slot="feedback-notes-view-map"
        >
          {showMap || parsed.path !== "" ? (
            <figcaption
              className="text-muted-foreground flex flex-wrap justify-between gap-x-3 text-xs"
              data-slot="feedback-notes-view-caption"
            >
              {showMap ? (
                <span>
                  {fillTemplate(
                    labels.mapCaption,
                    frame.w,
                    frame.h,
                  )}
                </span>
              ) : null}
              {parsed.path !== "" ? (
                <span
                  className="min-w-0 break-all"
                  data-slot="feedback-notes-view-page"
                >
                  {fillTemplate(labels.page, parsed.path)}
                </span>
              ) : null}
            </figcaption>
          ) : null}
          {showMap ? (
            /* The same facts are in the cards, so the sketch is for those who see it: pointers only, no tab stops. */
            <div
              aria-hidden="true"
              className="bg-muted/40 relative mx-auto w-full overflow-hidden rounded-md border"
              data-slot="feedback-notes-view-frame"
              style={{
                aspectRatio: `${frame.w} / ${frame.h}`,
                width: `min(100%, ${Math.round((MAP_MAX_HEIGHT * frame.w) / frame.h)}px)`,
              }}
            >
              {placed.map((item) => {
                const note = parsed.notes[item.index];
                if (!note) return null;
                const on = lit(item.index);
                return (
                  <button
                    className={cn(
                      "absolute min-h-1 min-w-1 border outline-none",
                      kindStyle(note.kind).box,
                      on && kindStyle(note.kind).lit,
                    )}
                    data-active={on ? "true" : undefined}
                    data-kind={note.kind ?? undefined}
                    data-note={note.n}
                    data-slot="feedback-notes-view-box"
                    key={item.index}
                    onClick={() => press(note.n)}
                    // The sketch is hidden from screen readers, so focus must never land in it: a click selects only.
                    onMouseDown={(event) => event.preventDefault()}
                    style={{
                      left: `${item.left}%`,
                      top: `${item.top}%`,
                      width: `${item.width}%`,
                      height: `${item.height}%`,
                      zIndex: on ? 2 : 1,
                    }}
                    tabIndex={-1}
                    type="button"
                    {...pointer(item.index)}
                  >
                    <NumberBadge
                      className="absolute top-0 left-0 size-4 rounded-none rounded-br text-[10px]"
                      kind={note.kind}
                      n={note.n}
                    />
                  </button>
                );
              })}
            </div>
          ) : null}
          {legend.length > 0 ? (
            /* A key to the sketch, so it is hidden from screen readers like the sketch: the kinds are words on the cards. */
            <ul
              aria-hidden="true"
              className="text-muted-foreground m-0 flex list-none flex-wrap gap-x-3 gap-y-1 p-0 text-xs"
              data-slot="feedback-notes-view-legend"
            >
              {legend.map((kind) => (
                <li
                  className="flex items-center gap-1.5"
                  data-kind={kind}
                  key={kind}
                >
                  <span
                    className={cn("block h-2.5 w-4 border", KIND_STYLE[kind].box)}
                  />
                  {labels.kinds[kind]}
                </li>
              ))}
            </ul>
          ) : null}
          {elsewhere.length > 0 ? (
            <p
              className="text-muted-foreground m-0 text-xs"
              data-slot="feedback-notes-view-other-pages"
            >
              {fillTemplate(labels.otherPages, numbers(elsewhere))}
            </p>
          ) : null}
          {unplaced.length > 0 ? (
            <p
              className="text-muted-foreground m-0 text-xs"
              data-slot="feedback-notes-view-not-on-map"
            >
              {fillTemplate(labels.notOnMap, numbers(unplaced))}
            </p>
          ) : null}
          {showMap && labels.hint !== "" ? (
            <p
              aria-hidden="true"
              className="text-muted-foreground m-0 text-xs"
              data-slot="feedback-notes-view-hint"
            >
              {labels.hint}
            </p>
          ) : null}
        </figure>
      ) : (
        <p
          className="text-muted-foreground m-0 text-xs"
          data-slot="feedback-notes-view-no-map"
        >
          {labels.noMap}
        </p>
      )}

      {/* `list-none` takes the list's role away in some screen readers: it is put back. */}
      <ol
        aria-label={labels.notes}
        className="m-0 flex list-none flex-col gap-2 p-0"
        role="list"
      >
        {parsed.notes.map((note, index) => {
          const on = lit(index);
          // A picture the app has comes out of the lines and onto the card, where it is seen without opening the fold.
          const found = pictureOf(note.lines, pictureIndex);
          const [what, ...how] = found ? found.lines : note.lines;
          // Only made for a picture that is shown: without one, the picture's labels are not read at all.
          const pictureText = found
            ? (found.picture.alt ?? fillTemplate(labels.picture, note.n))
            : "";
          return (
            <li
              className={cn(
                "bg-card text-card-foreground flex min-w-0 flex-col gap-1.5 rounded-lg border p-3 text-sm transition-colors",
                on && "border-primary ring-primary/30 ring-2",
              )}
              data-active={on ? "true" : undefined}
              data-kind={note.kind ?? undefined}
              data-note={note.n}
              data-slot="feedback-notes-view-card"
              key={index}
              {...hover(index)}
            >
              <div className="flex items-start gap-2">
                <button
                  aria-pressed={index === selectedIndex}
                  className="focus-visible:ring-ring/50 flex min-w-0 flex-1 items-start gap-2 rounded-sm text-left outline-none focus-visible:ring-[3px]"
                  onClick={() => press(note.n)}
                  type="button"
                >
                  <NumberBadge kind={note.kind} n={note.n} />
                  <span className="sr-only">
                    {fillTemplate(labels.note, note.n)}{" "}
                  </span>
                  <span className="min-w-0 flex-1 font-medium break-words whitespace-pre-wrap">
                    {note.words}
                  </span>
                </button>
                {showOnPage(note) ? (
                  <Button
                    className="h-auto shrink-0 p-0 text-xs"
                    onClick={() => onShow?.(note)}
                    type="button"
                    variant="link"
                  >
                    {labels.showOnPage}
                    {/* Every card has this link: the note's number tells them apart. */}
                    <span className="sr-only">
                      {" "}
                      {fillTemplate(labels.note, note.n)}
                    </span>
                  </Button>
                ) : null}
              </div>
              {note.kind || what ? (
                <p className="text-muted-foreground m-0 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs break-words">
                  {note.kind ? (
                    <Badge size="sm" variant={KIND_BADGE[note.kind]}>
                      {labels.kinds[note.kind]}
                    </Badge>
                  ) : null}
                  {what ? <span className="min-w-0">{what}</span> : null}
                </p>
              ) : null}
              {note.path ? (
                <p className="text-muted-foreground m-0 text-xs break-all">
                  {fillTemplate(labels.otherPage, note.path)}
                </p>
              ) : null}
              {found ? (
                /* The link is named by what is in it: the picture's alt, then where the link goes. No separator is put
                   between them, so a translation words both as it likes. */
                <a
                  className="focus-visible:ring-ring/50 bg-muted/40 block w-fit max-w-full overflow-hidden rounded-md border outline-none focus-visible:ring-[3px]"
                  data-slot="feedback-notes-view-picture"
                  href={found.picture.href}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  {/* A fixed height, so the card does not grow when the picture arrives; the alt shows if it does not. */}
                  <img
                    alt={pictureText}
                    className="block h-24 w-auto max-w-full object-contain"
                    loading="lazy"
                    src={found.picture.src}
                  />
                  <span className="sr-only"> {labels.openPicture}</span>
                </a>
              ) : null}
              {how.length > 0 ? (
                <details
                  className="text-xs"
                  data-slot="feedback-notes-view-how"
                >
                  <summary className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 w-fit cursor-pointer rounded-sm outline-none select-none focus-visible:ring-[3px]">
                    {fillTemplate(labels.howToFind, how.length)}
                  </summary>
                  <ul className="m-0 mt-1 flex list-none flex-col gap-1 p-0">
                    {how.map((line, lineIndex) => (
                      <li
                        className="text-muted-foreground break-words"
                        key={lineIndex}
                      >
                        {line}
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export {
  FeedbackNotesView,
  DEFAULT_LABELS as DEFAULT_FEEDBACK_NOTES_VIEW_LABELS,
};
