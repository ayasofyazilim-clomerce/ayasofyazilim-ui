"use client";

import * as React from "react";
import { defaultFilter, useCommandState } from "cmdk";
import { KeyboardIcon, XIcon } from "lucide-react";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@ayasofyazilim-clomerce/ui/components/command";
import { Kbd, KbdGroup } from "@ayasofyazilim-clomerce/ui/components/kbd";
import { GIVES_WAY_FIRST, GIVES_WAY_SECOND } from "./gives-way.internal";
import { hasContent, ItemIcon } from "./item-icon";
import {
  actionShortcutKey,
  ariaKeyShortcut,
  formatShortcut,
  itemShortcutKey,
} from "./shortcuts";
import type {
  AppShellCommand,
  AppShellLabels,
  AppShellNavGroup,
  AppShellShortcuts,
} from "./types";

/** Commands grouped by `group`, groups and commands in first-seen order. */
function groupCommands(commands: readonly AppShellCommand[]) {
  const groups = new Map<string, AppShellCommand[]>();
  for (const command of commands) {
    const group = groups.get(command.group);
    if (group) group.push(command);
    else groups.set(command.group, [command]);
  }
  return Array.from(groups, ([heading, items]) => ({ heading, items }));
}

/**
 * A link of a nav group, or one of an item's actions, as ⌘K lists it, with
 * the labels above it.
 */
export type NavCommandEntry = {
  key: string;
  kind: "item" | "action";
  /** The item's id, or the action's. */
  id: string;
  label: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  keywords?: string[];
  /**
   * The folders and section headings above an item; for an action, the item
   * too.
   */
  path: string[];
  href?: string;
  onSelect?: () => void;
};

/** The value cmdk filters and selects a nav entry by. */
function entryValue(group: AppShellNavGroup, entry: NavCommandEntry): string {
  return entry.path.length === 0
    ? `${group.label} ${entry.label}`
    : `${group.label} ${[...entry.path, entry.label].join(" / ")}`;
}

/** The `shortcuts.value` key of a nav entry. */
export function entryShortcutKey(entry: NavCommandEntry): string {
  return entry.kind === "item"
    ? itemShortcutKey(entry.id)
    : actionShortcutKey(entry.id);
}

/**
 * An entry's path and name on one line: "Orders / New order". Without room the
 * path is cut first, then the separator goes, and the name is cut last. The
 * text reads the same as one string: the separator keeps its spaces
 * (`whitespace-pre`), which a flex item would drop. Each label is a `bdi`, so
 * the labels follow the page's direction, as the breadcrumb's do, whatever
 * script each is in.
 */
function EntryName({
  path,
  label,
  pathClassName,
  className,
  ...props
}: Pick<NavCommandEntry, "path" | "label"> & {
  pathClassName?: string;
} & React.ComponentProps<"span">) {
  if (path.length === 0) {
    return (
      <span {...props} className={cn("truncate", className)}>
        {label}
      </span>
    );
  }
  return (
    <span
      {...props}
      data-slot="app-shell-entry-name"
      className={cn("flex min-w-0", className)}
    >
      <span className={cn("truncate", GIVES_WAY_FIRST, pathClassName)}>
        {path.map((part, index) => (
          <React.Fragment key={index}>
            {index > 0 ? " / " : null}
            <bdi>{part}</bdi>
          </React.Fragment>
        ))}
      </span>
      <span
        className={cn(
          "overflow-hidden whitespace-pre",
          GIVES_WAY_SECOND,
          pathClassName
        )}
      >
        {" / "}
      </span>
      <bdi className="truncate">{label}</bdi>
    </span>
  );
}

export type NavCommandGroup = { group: AppShellNavGroup; entries: NavCommandEntry[] };

/** A shortcut as keys: Ctrl Shift H. Hidden from assistive tech, which reads `aria-keyshortcuts`. */
function ShortcutKeys({
  shortcut,
  className,
}: {
  shortcut: string;
  className?: string;
}) {
  return (
    <KbdGroup aria-hidden="true" className={cn("shrink-0", className)}>
      {formatShortcut(shortcut).map((part, index) => (
        <Kbd key={index}>{part}</Kbd>
      ))}
    </KbdGroup>
  );
}

/** The entry a shortcut is being recorded for. */
export type Recording = { key: string } & Pick<NavCommandEntry, "path" | "label">;

/**
 * The bar under the ⌘K list that assigns and removes the highlighted entry's
 * shortcut. Its buttons are reached with Tab from the search box, so the
 * keyboard needs no buttons inside the options. While recording it says what
 * to do, and why a combo was refused.
 */
function ShortcutBar({
  navGroups,
  shortcuts,
  labels,
  recording,
  rejected,
  onRecordingChange,
}: {
  navGroups: NavCommandGroup[];
  shortcuts: AppShellShortcuts;
  labels: Required<AppShellLabels>;
  recording: Recording | null;
  rejected: string | null;
  onRecordingChange: (recording: Recording | null) => void;
}) {
  const selected = useCommandState((state) => state.value);
  const labelId = React.useId();
  const targets = React.useMemo(() => {
    const map = new Map<string, Recording>();
    for (const { group, entries } of navGroups) {
      for (const entry of entries) {
        map.set(entryValue(group, entry).trim(), {
          key: entryShortcutKey(entry),
          path: entry.path,
          label: entry.label,
        });
      }
    }
    return map;
  }, [navGroups]);
  const target = recording ?? targets.get(selected);
  if (!target) return null;
  const current = shortcuts.value[target.key];

  return (
    <div
      data-slot="app-shell-shortcut-bar"
      className="flex flex-wrap items-center gap-2 border-t px-3 py-2 text-xs"
      // cmdk handles Enter and the arrows on the whole menu; here they belong
      // to the bar's buttons. Escape still closes the dialog (Radix listens
      // on the document).
      onKeyDown={(event) => event.stopPropagation()}
    >
      <EntryName
        id={labelId}
        path={target.path}
        label={target.label}
        className="text-muted-foreground min-w-0 flex-1"
      />
      {recording ? (
        <span role="status" className="text-foreground">
          {labels.pressShortcut}
        </span>
      ) : current ? (
        <ShortcutKeys shortcut={current} />
      ) : null}
      {recording && rejected ? (
        <span role="alert" className="text-destructive flex items-center gap-1">
          {labels.shortcutReserved}
          <ShortcutKeys shortcut={rejected} />
        </span>
      ) : null}
      {!recording && current ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-describedby={labelId}
          onClick={() => {
            const next = { ...shortcuts.value };
            delete next[target.key];
            shortcuts.onChange(next);
          }}
        >
          <XIcon aria-hidden="true" />
          {labels.removeShortcut}
        </Button>
      ) : null}
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-describedby={labelId}
        aria-pressed={recording !== null}
        className="aria-pressed:bg-accent aria-pressed:text-accent-foreground"
        onClick={() => onRecordingChange(recording ? null : target)}
      >
        <KeyboardIcon aria-hidden="true" />
        {labels.assignShortcut}
      </Button>
    </div>
  );
}

/** The most links and actions of the nav the menu draws at once. */
const NAV_LIMIT = 50;

/**
 * A React key for each group: unique when two groups share an id, and the same
 * when a group with another id is put in front.
 */
function groupKeys(groups: readonly NavCommandGroup[]): string[] {
  const seen = new Map<string, number>();
  return groups.map(({ group }) => {
    const earlier = seen.get(group.id) ?? 0;
    seen.set(group.id, earlier + 1);
    return `nav-${earlier}-${group.id}`;
  });
}

/**
 * The rows that match, best first, ties in their given order; before typing,
 * all of them. Scored as cmdk would score them, which it only does for rows
 * that are mounted.
 */
function ranked<Row extends { value: string; keywords?: string[] }>(
  rows: readonly Row[],
  search: string
): readonly Row[] {
  if (search === "") return rows;
  return rows
    .map((row) => ({
      row,
      score: defaultFilter(
        row.value.trim(),
        search,
        row.keywords?.map((keyword) => keyword.trim())
      ),
    }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ row }) => row);
}

/**
 * The search box and the list. The dialog mounts it only while open, so
 * nothing is built while closed and a reopened menu starts empty. The rows
 * follow the typed text in the same render, as cmdk picks the first row right
 * after a change.
 */
function CommandResults({
  navGroups,
  commands,
  labels,
  shortcuts,
  run,
  choose,
}: {
  navGroups: NavCommandGroup[];
  commands: readonly AppShellCommand[];
  labels: Required<AppShellLabels>;
  shortcuts?: AppShellShortcuts;
  run: (entry: NavCommandEntry) => void;
  choose: (action: () => void) => void;
}) {
  const [search, setSearch] = React.useState("");
  // cmdk selects by `value`, so each one carries its group label, its folders
  // and its sections: searching one of those names lists its entries, and an
  // item label that repeats in two places stays two distinct entries.
  const navRows = React.useMemo(
    () =>
      navGroups.flatMap(({ group, entries }) =>
        entries.map((entry) => ({
          group,
          entry,
          value: entryValue(group, entry),
          keywords: entry.keywords,
        }))
      ),
    [navGroups]
  );
  const commandGroups = React.useMemo(
    () =>
      groupCommands(commands).map(({ heading, items }) => ({
        heading,
        rows: items.map((command) => ({
          command,
          value: `${command.group} ${command.label}`,
          keywords: command.keywords,
        })),
      })),
    [commands]
  );
  const matches = React.useMemo(
    () => ranked(navRows, search),
    [navRows, search]
  );
  // The best ones by score, then drawn group by group in the nav's order.
  const drawn = matches.slice(0, NAV_LIMIT);
  // Counted over the whole nav, so a search leaves every group's key alone.
  const keys = groupKeys(navGroups);

  return (
    <>
      <CommandInput
        placeholder={labels.commandPlaceholder}
        onValueChange={setSearch}
      />
      <CommandList label={labels.commandTitle}>
        <CommandEmpty>{labels.commandEmpty}</CommandEmpty>
        {navGroups.map(({ group }, index) => {
          const rows = drawn.filter((row) => row.group === group);
          if (rows.length === 0) return null;
          return (
            <CommandGroup key={keys[index]} heading={group.label}>
              {rows.map(({ entry, value }) => {
                const shortcut = shortcuts?.value[entryShortcutKey(entry)];
                return (
                  <CommandItem
                    key={entry.key}
                    value={value}
                    aria-keyshortcuts={
                      shortcut ? ariaKeyShortcut(shortcut) : undefined
                    }
                    onSelect={() => choose(() => run(entry))}
                  >
                    <ItemIcon icon={entry.icon} />
                    <EntryName
                      path={entry.path}
                      label={entry.label}
                      pathClassName="text-muted-foreground"
                    />
                    {hasContent(entry.badge) ? (
                      <span className="ml-auto">{entry.badge}</span>
                    ) : null}
                    {shortcut ? (
                      <ShortcutKeys
                        shortcut={shortcut}
                        className={
                          hasContent(entry.badge) ? "ml-2" : "ml-auto"
                        }
                      />
                    ) : null}
                  </CommandItem>
                );
              })}
            </CommandGroup>
          );
        })}
        {commandGroups.map(({ heading, rows: all }) => {
          const rows = ranked(all, search);
          if (rows.length === 0) return null;
          return (
            <CommandGroup key={`command-${heading}`} heading={heading}>
              {rows.map(({ command, value }) => (
                <CommandItem
                  key={command.id}
                  value={value}
                  onSelect={() => choose(command.onSelect)}
                >
                  <ItemIcon icon={command.icon} />
                  <span className="truncate">{command.label}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          );
        })}
      </CommandList>
      {navRows.length > NAV_LIMIT ? (
        // Kept while empty, so that screen readers hear it change.
        <p
          role="status"
          data-slot="app-shell-command-more"
          className="text-muted-foreground border-t px-3 py-2 text-xs empty:sr-only"
        >
          {matches.length > drawn.length
            ? labels.commandMore(drawn.length, matches.length)
            : null}
        </p>
      ) : null}
    </>
  );
}

export function AppShellCommandMenu({
  open,
  onOpenChange,
  navGroups,
  commands,
  labels,
  run,
  shortcuts,
  recording,
  rejected,
  onRecordingChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  navGroups: NavCommandGroup[];
  commands: readonly AppShellCommand[];
  labels: Required<AppShellLabels>;
  run: (entry: NavCommandEntry) => void;
  shortcuts?: AppShellShortcuts;
  recording: Recording | null;
  rejected: string | null;
  onRecordingChange: (recording: Recording | null) => void;
}) {
  const choose = (action: () => void) => {
    onOpenChange(false);
    action();
  };

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title={labels.commandTitle}
      description={labels.commandPlaceholder}
      inputLabel={labels.commandPlaceholder}
      closeLabel={labels.close}
      shouldFilter={false}
    >
      <CommandResults
        navGroups={navGroups}
        commands={commands}
        labels={labels}
        shortcuts={shortcuts}
        run={run}
        choose={choose}
      />
      {shortcuts ? (
        <ShortcutBar
          navGroups={navGroups}
          shortcuts={shortcuts}
          labels={labels}
          recording={recording}
          rejected={rejected}
          onRecordingChange={onRecordingChange}
        />
      ) : null}
    </CommandDialog>
  );
}
