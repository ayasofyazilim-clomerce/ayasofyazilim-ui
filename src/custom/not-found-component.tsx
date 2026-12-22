import { buttonVariants } from "@ayasofyazilim-clomerce/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@ayasofyazilim-clomerce/ui/components/empty";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import { House, SearchX } from "lucide-react";
import Link from "next/link";
import type * as React from "react";

export type NotFoundComponentLabels = {
  /** Default: "Not found" */
  title?: string;
  /** Default: "What you are looking for does not exist or was removed." */
  description?: string;
  /** The link to `homeHref`. Default: "Go home" */
  goHome?: string;
};

export const DEFAULT_NOT_FOUND_COMPONENT_LABELS: Required<NotFoundComponentLabels> =
  {
    title: "Not found",
    description: "What you are looking for does not exist or was removed.",
    goHome: "Go home",
  };

export type NotFoundComponentProps = {
  labels?: NotFoundComponentLabels;
  /** The "Go home" link. Default: "/" */
  homeHref?: string;
  /** Shows the "Go home" link. Default: true */
  showHomeButton?: boolean;
  /** Replaces the default icon. */
  icon?: React.ReactNode;
  className?: string;
};

/**
 * "Not found" for an area of a page, such as a record that does not exist,
 * inside the app's frame. Not a client module: a server component can return
 * it, so it is part of the server HTML. For a full-screen 404 page, use
 * `AwesomeNotFound`.
 */
export function NotFoundComponent({
  labels,
  homeHref = "/",
  showHomeButton = true,
  icon,
  className,
}: NotFoundComponentProps) {
  const d = DEFAULT_NOT_FOUND_COMPONENT_LABELS;
  return (
    <section
      className={cn(
        "flex h-full min-h-96 w-full items-center justify-center px-4 py-12",
        className
      )}
    >
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            {icon ?? <SearchX aria-hidden="true" />}
          </EmptyMedia>
          <EmptyTitle>{labels?.title ?? d.title}</EmptyTitle>
          <EmptyDescription>
            {labels?.description ?? d.description}
          </EmptyDescription>
        </EmptyHeader>
        {showHomeButton ? (
          <EmptyContent>
            <Link
              href={homeHref}
              className={buttonVariants({ variant: "outline", size: "sm" })}
              data-testid="not-found-go-home"
            >
              <House aria-hidden="true" />
              <span>{labels?.goHome ?? d.goHome}</span>
            </Link>
          </EmptyContent>
        ) : null}
      </Empty>
    </section>
  );
}
