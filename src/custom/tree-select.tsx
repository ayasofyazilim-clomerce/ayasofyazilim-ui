"use client";

import * as React from "react";
import { ChevronRightIcon, SearchIcon } from "lucide-react";

import { Checkbox } from "@ayasofyazilim-clomerce/ui/components/checkbox";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@ayasofyazilim-clomerce/ui/components/collapsible";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@ayasofyazilim-clomerce/ui/components/input-group";
import { Label } from "@ayasofyazilim-clomerce/ui/components/label";
import { useControllableState } from "@ayasofyazilim-clomerce/ui/hooks/use-controllable-state";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import {
  disabledIds,
  foldSearch,
  leafState,
  leavesOf,
  shownIds,
  toggleId,
} from "./tree-select.internal";

export type TreeSelectNode = {
  /** Unique in the whole tree, groups included. */
  id: string;
  label: string;
  description?: string;
  /** On a group, disables every leaf under it. */
  disabled?: boolean;
  /** Present on a group, absent on a leaf. */
  children?: TreeSelectNode[];
};

export type TreeSelectLabels = {
  /** A group's count. Default: `${count} chosen` */
  chosen: (count: number) => string;
  /** Announced by the built-in search box; counts leaves. Default: "1 result", `${count} results` */
  results: (count: number) => string;
};

export type TreeSelectLeafState = {
  checked: boolean;
  /** A click does nothing. */
  disabled: boolean;
  /** Chosen, but the leaf or a group above it is disabled: once unticked, it can't be ticked again. */
  onlyUncheck: boolean;
};

export type TreeSelectProps = {
  nodes: TreeSelectNode[];
  /** Ids of the chosen leaves. */
  value: string[];
  onValueChange: (value: string[]) => void;
  /** The search text, when the app holds it. */
  search?: string;
  onSearchChange?: (search: string) => void;
  /** Draws the built-in search box. Default: true */
  showSearch?: boolean;
  /** Default: "Search..." */
  searchPlaceholder?: string;
  /** Default: "No results found." */
  emptyText?: string;
  /** Groups open at first: all, none, or these ids. Default: false */
  defaultExpanded?: boolean | string[];
  /** Default: true */
  showGroupCount?: boolean;
  /** Replaces a leaf's label and description. No links or buttons inside. */
  renderLeaf?: (
    leaf: TreeSelectNode,
    state: TreeSelectLeafState
  ) => React.ReactNode;
  labels?: Partial<TreeSelectLabels>;
  /** Default: false */
  disabled?: boolean;
  /** Also the prefix of the test ids. */
  id?: string;
  className?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
};

/** How many leaves a search shows; all of them for an empty search. */
export function countTreeSelectMatches(
  nodes: TreeSelectNode[],
  search: string
): number {
  const shown = shownIds(nodes, search);
  return leavesOf(nodes).filter((leaf) => shown.has(leaf.id)).length;
}

/** What every row needs from the field. */
type RowField = Pick<TreeSelectProps, "renderLeaf" | "onValueChange"> & {
  value: string[];
  shown: Set<string>;
  disabledNodes: Set<string>;
  disabled: boolean;
  isOpen: (id: string) => boolean;
  toggleOpen: (id: string) => void;
  /** The text of a group's count; undefined draws none. */
  groupCount: (group: TreeSelectNode) => string | undefined;
  testId: (id: string) => string | undefined;
};

type RowProps = { node: TreeSelectNode; field: RowField };

function Rows({
  nodes,
  field,
  ...props
}: { nodes: TreeSelectNode[]; field: RowField } & React.ComponentProps<"ul">) {
  return (
    // Safari drops the list role from an unstyled list, so it is set here.
    <ul role="list" {...props}>
      {nodes
        .filter((node) => field.shown.has(node.id))
        .map((node) =>
          node.children ? (
            <GroupRow key={node.id} node={node} field={field} />
          ) : (
            <LeafRow key={node.id} node={node} field={field} />
          )
        )}
    </ul>
  );
}

function GroupRow({ node, field }: RowProps) {
  const labelId = React.useId();
  const count = field.groupCount(node);
  return (
    <li>
      <Collapsible
        open={field.isOpen(node.id)}
        onOpenChange={() => field.toggleOpen(node.id)}
      >
        <CollapsibleTrigger
          data-testid={field.testId(node.id)}
          className="hover:bg-accent hover:text-accent-foreground focus-visible:ring-ring/50 group/row flex min-h-9 w-full scroll-my-1 items-start gap-2 rounded-md px-2 py-2 text-start text-sm leading-5 font-medium outline-none focus-visible:ring-[3px] [&[data-state=open]>svg]:rotate-90"
        >
          <ChevronRightIcon
            aria-hidden
            className="text-muted-foreground mt-0.5 size-4 shrink-0 transition-transform"
          />
          <span id={labelId} className="min-w-0 flex-1 wrap-anywhere">
            {node.label}
          </span>
          {/* A real space: without it the button's name is "Delivery2 chosen". */}
          {count && " "}
          {count && (
            <span className="text-muted-foreground group-hover/row:text-accent-foreground max-w-1/2 shrink-0 text-end font-normal">
              {count}
            </span>
          )}
        </CollapsibleTrigger>
        <CollapsibleContent>
          <Rows
            nodes={node.children ?? []}
            field={field}
            aria-labelledby={labelId}
            className="ps-4"
          />
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

function LeafRow({ node, field }: RowProps) {
  const id = React.useId();
  const state = leafState(
    field.value.includes(node.id),
    field.disabledNodes.has(node.id),
    field.disabled
  );
  const description = field.renderLeaf ? undefined : node.description;
  return (
    // `relative` holds the hidden input Radix adds inside a form.
    <li className="relative grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 px-2 text-sm leading-5">
      <Checkbox
        id={id}
        checked={state.checked}
        // Not `disabled` for one leaf: that would drop the focus when a
        // chosen leaf is unticked for good.
        disabled={field.disabled}
        aria-disabled={(!field.disabled && state.disabled) || undefined}
        aria-describedby={description ? `${id}-description` : undefined}
        data-testid={field.testId(node.id)}
        // The margin scrolls the whole row into view, and a focused box keeps its
        // ring at full strength.
        className="my-2.5 scroll-my-2.5 aria-disabled:cursor-not-allowed aria-disabled:not-focus-visible:opacity-50"
        // Not `onCheckedChange`: Radix also calls that on a form reset.
        onClick={(event) => {
          if (state.disabled) event.preventDefault();
          else field.onValueChange(toggleId(field.value, node.id));
        }}
      />
      <Label
        htmlFor={id}
        className="block py-2 leading-5 font-normal wrap-anywhere peer-aria-disabled:cursor-not-allowed peer-aria-disabled:opacity-50"
      >
        {field.renderLeaf ? field.renderLeaf(node, state) : node.label}
      </Label>
      {description && (
        <p
          id={`${id}-description`}
          className="text-muted-foreground col-start-2 -mt-1.5 pb-2 wrap-anywhere"
        >
          {description}
        </p>
      )}
    </li>
  );
}

/**
 * A form field, always visible, where a person ticks several leaves in a tree
 * of groups. A group only opens and closes. The app holds the value.
 */
export function TreeSelect({
  nodes,
  value,
  onValueChange,
  search,
  onSearchChange,
  showSearch = true,
  searchPlaceholder = "Search...",
  emptyText = "No results found.",
  defaultExpanded = false,
  showGroupCount = true,
  renderLeaf,
  labels,
  disabled = false,
  id,
  className,
  "aria-invalid": invalid,
  ...aria
}: TreeSelectProps) {
  const [text = "", setText] = useControllableState<string>({
    prop: search,
    defaultProp: "",
    onChange: onSearchChange,
  });
  const query = foldSearch(text);

  // The groups that are not as `defaultExpanded` had them. Kept apart from
  // the ones closed during a search, so clearing the search brings them back.
  const [expandedAtFirst] = React.useState(defaultExpanded);
  const [toggled, setToggled] = React.useState<string[]>([]);
  const [closed, setClosed] = React.useState({ query, ids: [] as string[] });
  if (closed.query !== query) setClosed({ query, ids: [] });

  const {
    chosen = (count: number) => `${count} chosen`,
    results = (count: number) =>
      count === 1 ? "1 result" : `${count} results`,
  } = labels ?? {};
  const shown = shownIds(nodes, text);
  const matches = countTreeSelectMatches(nodes, text);
  const testId = (suffix: string) => (id ? `${id}_${suffix}` : undefined);

  const field: RowField = {
    value,
    onValueChange,
    renderLeaf,
    shown,
    disabledNodes: disabledIds(nodes),
    disabled,
    testId,
    isOpen: (groupId) => {
      if (query) return !closed.ids.includes(groupId);
      const openAtFirst = Array.isArray(expandedAtFirst)
        ? expandedAtFirst.includes(groupId)
        : expandedAtFirst;
      return openAtFirst !== toggled.includes(groupId);
    },
    toggleOpen: (groupId) => {
      if (query)
        setClosed((prev) => ({ ...prev, ids: toggleId(prev.ids, groupId) }));
      else setToggled((prev) => toggleId(prev, groupId));
    },
    groupCount: (group) => {
      const count = leavesOf([group]).filter((leaf) =>
        value.includes(leaf.id)
      ).length;
      return showGroupCount && count > 0 ? chosen(count) : undefined;
    },
  };

  return (
    <div
      {...aria}
      role="group"
      id={id}
      data-testid={id}
      data-slot="tree-select"
      className={cn("relative flex min-w-0 flex-col gap-2", className)}
    >
      {showSearch && (
        <InputGroup className="shrink-0">
          <InputGroupAddon>
            <SearchIcon aria-hidden />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            aria-label={searchPlaceholder}
            placeholder={searchPlaceholder}
            data-testid={testId("search")}
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              // Enter must not submit the form.
              if (event.key === "Enter") event.preventDefault();
            }}
          />
        </InputGroup>
      )}
      <div
        data-slot="tree-select-list"
        // The padding keeps the focus ring inside the scroll area.
        className={cn(
          "border-input min-h-0 overflow-y-auto rounded-md border p-1",
          invalid && "border-destructive"
        )}
      >
        {matches > 0 ? (
          <Rows nodes={nodes} field={field} />
        ) : (
          <p className="text-muted-foreground px-2 py-2 text-sm">{emptyText}</p>
        )}
      </div>
      {showSearch && (
        <span role="status" className="sr-only">
          {query && (matches > 0 ? results(matches) : emptyText)}
        </span>
      )}
    </div>
  );
}
