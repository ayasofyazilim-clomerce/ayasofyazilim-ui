import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import { cva } from "class-variance-authority";
import type * as React from "react";

export type FormReadyContent = {
  icon?: React.ReactNode;
  title: React.ReactNode;
  message?: React.ReactNode;
  /** A link or button that fixes what is missing, such as "Create one". */
  action?: React.ReactNode;
};

export type FormReadyComponentProps = {
  children: React.ReactNode;
  /** Covers the children while true (and `content` is given). */
  active: boolean;
  content: FormReadyContent | null;
  variant?: "default" | "compact";
  className?: string;
};

const contentVariants = cva(
  "absolute inset-0 z-10 flex size-full flex-col items-center justify-center overflow-hidden text-center",
  {
    variants: {
      variant: {
        default: "gap-4 px-4 py-8 lg:px-12 lg:py-16",
        compact: "gap-1 px-1 py-3 lg:px-4 lg:py-5",
      },
    },
    defaultVariants: { variant: "default" },
  }
);

const titleVariants = cva(
  "font-bold leading-none tracking-tight text-foreground",
  {
    variants: {
      variant: {
        default: "text-2xl md:text-3xl xl:text-4xl",
        compact: "text-base md:text-lg xl:text-xl",
      },
    },
    defaultVariants: { variant: "default" },
  }
);

const messageVariants = cva("font-light text-muted-foreground", {
  variants: {
    variant: {
      default: "md:text-lg xl:text-xl",
      compact: "text-xs xl:text-sm",
    },
  },
  defaultVariants: { variant: "default" },
});

const overlayVariants = cva("absolute inset-0 z-[9] overflow-hidden", {
  variants: {
    variant: {
      default: "bg-background/90",
      compact: "bg-background/50",
    },
  },
  defaultVariants: { variant: "default" },
});

/**
 * Shows its children (usually a form) behind a message while something they
 * need is missing, such as "There are no scopes yet" with a link to create
 * one. While covered, the children cannot be clicked, focused or read by
 * assistive technology. Not a client module: a server component can render it.
 */
export function FormReadyComponent({
  children,
  active,
  content,
  variant = "default",
  className,
}: FormReadyComponentProps) {
  if (!active || !content) return <>{children}</>;
  return (
    <div
      data-slot="form-ready"
      className={cn("relative size-full overflow-hidden", className)}
    >
      {/* `inert` keeps focus and clicks out; `aria-hidden` says the same to
          assistive technology that does not read `inert` yet. */}
      <div
        inert
        aria-hidden="true"
        className="pointer-events-none isolate h-full overflow-hidden select-none"
      >
        {children}
      </div>
      <div aria-hidden="true" className={overlayVariants({ variant })} />
      <div className={contentVariants({ variant })}>
        {content.icon}
        <h2 className={titleVariants({ variant })}>{content.title}</h2>
        {content.message ? (
          <p className={messageVariants({ variant })}>{content.message}</p>
        ) : null}
        {content.action}
      </div>
    </div>
  );
}
