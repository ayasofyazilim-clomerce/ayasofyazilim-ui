"use no memo";
// TanStack's context object is the same across renders, so the React Compiler
// would keep the output of a cell that has to be drawn again.
import { flexRender } from "@tanstack/react-table";
import type { ComponentType, ReactNode } from "react";

const sourceKeys = new Map<string, number>();
const functionKeys = new WeakMap<object, number>();
let lastKey = 0;

/**
 * The same key for a function that was only written again, another key for
 * another function: what it calls may use other hooks. A native or bound
 * function hides its source, so it is told apart by identity.
 */
export function sourceKey(fn: unknown): number {
  if (typeof fn !== "function") return 0;
  let key = functionKeys.get(fn);
  if (key === undefined) {
    const source = Function.prototype.toString.call(fn);
    const hidden = source.includes("[native code]");
    key = (hidden ? undefined : sourceKeys.get(source)) ?? ++lastKey;
    if (!hidden) sourceKeys.set(source, key);
    functionKeys.set(fn, key);
  }
  return key;
}

function Content<T>({
  draw,
  context,
}: {
  draw: (context: T) => ReactNode;
  context: T;
}) {
  return draw(context);
}

/** flexRender, but a function written again keeps its content mounted. */
export function renderContent<T>(
  content: ReactNode | ComponentType<T> | ((context: T) => ReactNode),
  context: T
): ReactNode {
  if (typeof content !== "function" || content.prototype?.isReactComponent) {
    return flexRender(content as ComponentType<object>, context as object);
  }
  return (
    <Content
      key={sourceKey(content)}
      draw={content as (context: T) => ReactNode}
      context={context}
    />
  );
}
