"use client";

/** Internal to `RelationCanvas`: the pieces its nodes, panel and toolbar share. */
import * as React from "react";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import type { RelationCanvasTone } from "./graph";

/** The pictures a graph names: its data comes from a server, components can't. */
export type RelationCanvasIcons = Record<
  string,
  React.ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" }>
>;

export const IconsContext = React.createContext<RelationCanvasIcons>({});

/** Draws nothing for a name without a picture, and for none. */
export function CanvasIcon({
  name,
  className,
}: {
  name: string | undefined;
  className?: string;
}) {
  const icons = React.useContext(IconsContext);
  const Icon = name && Object.hasOwn(icons, name) ? icons[name] : undefined;
  return Icon ? (
    <Icon aria-hidden="true" className={cn("size-4", className)} />
  ) : null;
}

const DOT: Record<RelationCanvasTone, string> = {
  destructive: "bg-destructive",
  warning: "bg-warning",
  info: "bg-info",
  success: "bg-success",
  muted: "bg-muted-foreground/50",
};

/** The colour of a state. The state's words always stand next to it. */
export function ToneDot({
  tone,
  className,
}: {
  tone: RelationCanvasTone;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      data-tone={tone}
      className={cn("size-2 shrink-0 rounded-full", DOT[tone], className)}
    />
  );
}
