"use client";

/** Internal to `RelationCanvas`: the selected card's details. */
import * as React from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import type { RelationCanvasCard } from "./graph";
import type { ResolvedLabels } from "./labels";
import { CanvasIcon, ToneDot } from "./parts";

/** A card this one is connected to, or a frame that hangs off the root. */
export type CanvasConnection = Pick<
  RelationCanvasCard,
  "id" | "title" | "status" | "tone" | "icon"
> & {
  /** The id is a frame's: the canvas moves to it, nothing is selected. */
  frame?: true;
};

/**
 * The selected card's details, beside the canvas and not over it: the canvas
 * stays in reach. Its connections select the next card, so a person can walk
 * from a project to a task to whoever it waits for.
 */
export function CanvasPanel({
  card,
  connections,
  labels,
  onSelect,
  onShowFrame,
  onClose,
}: {
  card: RelationCanvasCard;
  connections: CanvasConnection[];
  labels: ResolvedLabels;
  onSelect: (id: string) => void;
  onShowFrame: (id: string) => void;
  onClose: () => void;
}) {
  const panel = React.useRef<HTMLElement>(null);
  const body = React.useRef<HTMLDivElement>(null);
  const heading = React.useRef<HTMLHeadingElement>(null);
  // The card a connection was pressed for. Its button goes with the old card,
  // so the focus moves to the new card's title, and Escape still closes.
  const walking = React.useRef<string | null>(null);
  React.useEffect(() => {
    // A new card starts at its top, not where the last one was scrolled to.
    if (body.current) body.current.scrollTop = 0;
    // Only while the focus is lost or still in the panel: when the app took
    // its time, the person may have moved on.
    const active = document.activeElement;
    const free =
      !active ||
      active === document.body ||
      Boolean(panel.current?.contains(active));
    if (walking.current === card.id && free) {
      heading.current?.focus({ preventScroll: true });
    }
    walking.current = null;
  }, [card.id]);

  return (
    <aside
      aria-label={labels.details}
      className="bg-card text-card-foreground absolute inset-x-3 bottom-3 z-10 flex max-h-[60%] flex-col rounded-xl border shadow-lg md:group-not-data-narrow/canvas:inset-x-auto md:group-not-data-narrow/canvas:top-3 md:group-not-data-narrow/canvas:right-3 md:group-not-data-narrow/canvas:max-h-none md:group-not-data-narrow/canvas:w-88"
      data-slot="relation-canvas-panel"
      ref={panel}
    >
      <header className="flex items-start gap-3 p-4 pb-3">
        {card.icon ? (
          <span className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-md">
            <CanvasIcon name={card.icon} />
          </span>
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2
            className="focus-visible:ring-ring rounded-sm text-base leading-tight font-semibold break-words outline-none focus-visible:ring-2"
            ref={heading}
            tabIndex={-1}
          >
            {card.title}
          </h2>
          <p className="flex flex-wrap items-center gap-1.5 text-sm">
            <ToneDot tone={card.tone} />
            <span className="sr-only">{labels.status}: </span>
            {card.status}
            {card.detail ? (
              <span className="text-muted-foreground">{card.detail}</span>
            ) : null}
          </p>
        </div>
        <Button
          aria-label={labels.closeDetails}
          className="-mt-1 -mr-1 size-8"
          onClick={onClose}
          size="icon"
          variant="ghost"
        >
          <X aria-hidden="true" className="size-4" />
        </Button>
      </header>
      <div
        className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 pb-4"
        ref={body}
      >
        {card.facts && card.facts.length > 0 ? (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 border-t pt-3 text-sm">
            {card.facts.map((fact, index) => (
              <div className="contents" key={index}>
                <dt className="text-muted-foreground">{fact.label}</dt>
                <dd className="min-w-0 text-right break-words">{fact.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        {card.rows && card.rows.items.length > 0 ? (
          <section className="flex flex-col gap-1 border-t pt-3">
            <h3 className="text-sm font-medium">{card.rows.label}</h3>
            <ul className="-mx-2 flex flex-col">
              {card.rows.items.map((row) => (
                <li key={row.id}>
                  {row.href ? (
                    <Link
                      className="hover:bg-muted focus-visible:ring-ring flex flex-col gap-0.5 rounded-md px-2 py-1.5 outline-none focus-visible:ring-2"
                      href={row.href}
                    >
                      <PanelRow {...row} />
                    </Link>
                  ) : (
                    <div className="flex flex-col gap-0.5 px-2 py-1.5">
                      <PanelRow {...row} />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {connections.length > 0 ? (
          <section className="flex flex-col gap-1 border-t pt-3">
            <h3 className="text-sm font-medium">{labels.connected}</h3>
            <ul className="-mx-2 flex flex-col">
              {connections.map((item) => (
                <li key={item.id}>
                  <button
                    className="hover:bg-muted focus-visible:ring-ring flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-left outline-none focus-visible:ring-2"
                    onClick={() => {
                      if (item.frame) {
                        onShowFrame(item.id);
                        return;
                      }
                      walking.current = item.id;
                      onSelect(item.id);
                    }}
                    type="button"
                  >
                    <CanvasIcon
                      className="text-muted-foreground shrink-0"
                      name={item.icon}
                    />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <PanelRow {...item} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
      {card.action || card.secondaryAction ? (
        <footer className="flex flex-wrap justify-end gap-2 border-t p-3">
          {card.secondaryAction ? (
            <Button asChild size="sm" variant="outline">
              <Link href={card.secondaryAction.href}>
                {card.secondaryAction.label}
              </Link>
            </Button>
          ) : null}
          {card.action ? (
            <Button asChild size="sm">
              <Link href={card.action.href}>{card.action.label}</Link>
            </Button>
          ) : null}
        </footer>
      ) : null}
    </aside>
  );
}

function PanelRow({
  title,
  status,
  tone,
}: Pick<RelationCanvasCard, "title" | "status" | "tone">) {
  return (
    <>
      <span className="truncate text-sm" title={title}>
        {title}
      </span>
      <span className="text-muted-foreground flex items-center gap-1.5 text-xs">
        <ToneDot tone={tone} />
        {status}
      </span>
    </>
  );
}
