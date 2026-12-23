import { foldNavText } from "@ayasofyazilim-clomerce/ui/custom/app-shell/nav-tree";
import type { TreeSelectLeafState, TreeSelectNode } from "./tree-select";

/** The text a search compares with; empty means no search. */
export function foldSearch(search: string): string {
  return foldNavText(search.trim());
}

/** Every leaf, at any depth. A group without children is not a leaf. */
export function leavesOf(nodes: TreeSelectNode[]): TreeSelectNode[] {
  return nodes.flatMap((node) =>
    node.children ? leavesOf(node.children) : [node]
  );
}

/**
 * The ids of the rows a search shows: matching leaves, everything in a
 * matching group, and the groups above them. Without a search, every row.
 * A group with no leaf in it is never shown.
 */
export function shownIds(nodes: TreeSelectNode[], search: string): Set<string> {
  const query = foldSearch(search);
  const ids = new Set<string>();
  const visit = (node: TreeSelectNode, inMatch: boolean): boolean => {
    const matches =
      inMatch ||
      foldNavText(node.label).includes(query) ||
      foldNavText(node.description ?? "").includes(query);
    const shown = node.children
      ? node.children.filter((child) => visit(child, matches)).length > 0
      : matches;
    if (shown) ids.add(node.id);
    return shown;
  };
  nodes.forEach((node) => visit(node, false));
  return ids;
}

/** The ids of the nodes that are disabled themselves or by a group above. */
export function disabledIds(
  nodes: TreeSelectNode[],
  above = false
): Set<string> {
  const ids = new Set<string>();
  for (const node of nodes) {
    const disabled = above || Boolean(node.disabled);
    if (disabled) ids.add(node.id);
    disabledIds(node.children ?? [], disabled).forEach((id) => ids.add(id));
  }
  return ids;
}

export function leafState(
  checked: boolean,
  leafDisabled: boolean,
  fieldDisabled: boolean
): TreeSelectLeafState {
  return {
    checked,
    disabled: fieldDisabled || (leafDisabled && !checked),
    onlyUncheck: !fieldDisabled && leafDisabled && checked,
  };
}

/** Removes the id, or adds it last. The rest keep their order, once each. */
export function toggleId(ids: string[], id: string): string[] {
  const unique = Array.from(new Set(ids));
  return unique.includes(id)
    ? unique.filter((other) => other !== id)
    : [...unique, id];
}
