import { Skeleton } from "@ayasofyazilim-clomerce/ui/components/skeleton";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";

const FRAME = "bg-muted/60 flex flex-col gap-2.5 rounded-xl border p-3";

/** A frame of `cards` placeholder cards under a placeholder title. */
function Frame({
  cards,
  columns = 1,
  className,
}: {
  cards: number;
  columns?: 1 | 2;
  className?: string;
}) {
  return (
    <div className={cn(FRAME, className)}>
      <Skeleton className="h-4 w-28" />
      <div className={cn("grid gap-2", columns === 2 && "grid-cols-2")}>
        {Array.from({ length: cards }, (_, index) => (
          <Skeleton className="h-11" key={index} />
        ))}
      </div>
    </div>
  );
}

/**
 * The shape of a `RelationCanvas` while its data loads. It has no state and
 * no "use client", so a route's loading file can render it on the server. It
 * fills its parent, like the canvas.
 */
export function RelationCanvasLoading({
  layout = "root",
  label = "Loading",
  className,
}: {
  /** `root`: frames on both sides of a card. `frames`: equal frames in rows. */
  layout?: "root" | "frames";
  /** What a screen reader hears. */
  label?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "relative flex size-full min-h-0 items-center justify-center overflow-hidden",
        "bg-[radial-gradient(color-mix(in_oklab,var(--foreground)_26%,transparent)_1px,transparent_1px)] bg-size-[24px_24px]",
        className,
      )}
      data-slot="relation-canvas-loading"
      role="status"
    >
      <span className="sr-only">{label}</span>
      <div
        aria-hidden="true"
        className="flex w-full max-w-6xl items-center justify-center gap-14 p-5"
      >
        {layout === "root" ? (
          <>
            <div className="hidden w-80 flex-col gap-6 md:flex">
              <Frame cards={8} columns={2} />
              <Frame cards={2} columns={2} />
            </div>
            <Skeleton className="h-14 w-44 shrink-0 rounded-xl" />
            <div className="hidden w-48 flex-col gap-6 sm:flex">
              <Frame cards={5} />
              <Frame cards={2} />
            </div>
          </>
        ) : (
          <div className="grid w-full gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }, (_, index) => (
              <Frame
                cards={6}
                className={cn(index > 2 && "max-sm:hidden")}
                columns={2}
                key={index}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
