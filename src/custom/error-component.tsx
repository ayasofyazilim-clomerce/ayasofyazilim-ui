"use client";

import { Badge } from "@ayasofyazilim-clomerce/ui/components/badge";
import {
  Button,
  buttonVariants,
} from "@ayasofyazilim-clomerce/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@ayasofyazilim-clomerce/ui/components/empty";
import { CopyButton } from "@ayasofyazilim-clomerce/ui/custom/copy-button";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import { Clock, House, LogIn, RefreshCw, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";

export type ErrorComponentLabels = {
  /** Title of the error view. Default: "Something went wrong" */
  title?: string;
  /** Text when no `message` is passed. Default: "An unknown error occurred." */
  unknownError?: string;
  /** The retry button. Default: "Try again" */
  tryAgain?: string;
  /** The link to `homeHref`. Default: "Go home" */
  goHome?: string;
  /** The link to `signOutHref`. Default: "Sign out" */
  signOut?: string;
  /** Accessible name of the list of `missingPolicies`. Default: "Missing permissions" */
  missingPolicies?: string;
  /** Title once the session has ended. Default: "Your session has expired" */
  sessionExpiredTitle?: string;
  /** Text once the session has ended. */
  sessionExpiredDescription?: string;
  /** The link to `loginHref` once the session has ended. Default: "Log in again" */
  logIn?: string;
  /** Before the id of `reference`. Default: "Request ID" */
  requestId?: string;
  /** The button that copies the request id. Default: "Copy request ID" */
  copyRequestId?: string;
  /** The same button when there is a code and no request id. Default: "Copy error code" */
  copyCode?: string;
  /** The button's name right after copying. Default: "Copied" */
  copied?: string;
};

export const DEFAULT_ERROR_COMPONENT_LABELS: Required<ErrorComponentLabels> = {
  title: "Something went wrong",
  unknownError: "An unknown error occurred.",
  tryAgain: "Try again",
  goHome: "Go home",
  signOut: "Sign out",
  missingPolicies: "Missing permissions",
  sessionExpiredTitle: "Your session has expired",
  sessionExpiredDescription:
    "For your security, you have been signed out. Log in again to continue.",
  logIn: "Log in again",
  requestId: "Request ID",
  copyRequestId: "Copy request ID",
  copyCode: "Copy error code",
  copied: "Copied",
};

// A label passed as `undefined` (a missing translation) keeps its default.
function errorComponentLabels(
  labels: ErrorComponentLabels | undefined
): Required<ErrorComponentLabels> {
  const d = DEFAULT_ERROR_COMPONENT_LABELS;
  return {
    title: labels?.title ?? d.title,
    unknownError: labels?.unknownError ?? d.unknownError,
    tryAgain: labels?.tryAgain ?? d.tryAgain,
    goHome: labels?.goHome ?? d.goHome,
    signOut: labels?.signOut ?? d.signOut,
    missingPolicies: labels?.missingPolicies ?? d.missingPolicies,
    sessionExpiredTitle: labels?.sessionExpiredTitle ?? d.sessionExpiredTitle,
    sessionExpiredDescription:
      labels?.sessionExpiredDescription ?? d.sessionExpiredDescription,
    logIn: labels?.logIn ?? d.logIn,
    requestId: labels?.requestId ?? d.requestId,
    copyRequestId: labels?.copyRequestId ?? d.copyRequestId,
    copyCode: labels?.copyCode ?? d.copyCode,
    copied: labels?.copied ?? d.copied,
  };
}

/** Ends the session; a server action fits. It may redirect by itself. */
export type ErrorComponentSignOut = (options: {
  redirectTo: string;
}) => Promise<unknown>;

/** What a user can hand to support to find this error. */
export type ErrorComponentReference = {
  /** The error's code, such as `Orders:0042`. */
  code?: string | null;
  /** The id of the failed request in the server's logs. */
  requestId?: string | null;
};

export type ErrorComponentProps = {
  /** What went wrong, shown under the title. */
  message?: string;
  labels?: ErrorComponentLabels;
  /**
   * When given, the view says the session has expired and calls this once on
   * mount with `{ redirectTo: loginHref }`, then goes to `loginHref` in case it
   * returned without redirecting. Pass it only when the session really ended
   * (a 401), so other errors keep the user signed in.
   */
  signOut?: ErrorComponentSignOut;
  /** Runs on "Try again". Default: `router.refresh()`. */
  onRetry?: () => void;
  /** The "Go home" link. Default: "/" */
  homeHref?: string;
  /** Shows the "Go home" link. Default: true */
  showHomeButton?: boolean;
  /** Where to log in again after the session ended. Default: "/login" */
  loginHref?: string;
  /** When given, a "Sign out" link to it is shown under the buttons (not once the session ended). */
  signOutHref?: string;
  /** Permissions the user lacks, shown as badges. */
  missingPolicies?: string[];
  /**
   * Shown in one line under the buttons, with a button that copies the request
   * id (the code when there is no id). Nothing shows when both are empty, or
   * once the session has ended.
   */
  reference?: ErrorComponentReference;
  className?: string;
};

function ReferenceLine({
  reference,
  text,
}: {
  reference: ErrorComponentReference | undefined;
  text: Required<ErrorComponentLabels>;
}) {
  const { code, requestId } = reference ?? {};
  const copied = requestId || code;
  if (!copied) return null;
  return (
    <div
      className="text-muted-foreground flex max-w-full flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs"
      data-testid="error-component-reference"
    >
      {code && requestId ? (
        <code className="min-w-0 wrap-anywhere">{code}</code>
      ) : null}
      {/* One box, so that the button stays next to what it copies. */}
      <div className="flex min-w-0 items-center gap-1">
        <span className="min-w-0 text-wrap">
          {requestId ? `${text.requestId} ` : null}
          <code className="break-all">{copied}</code>
        </span>
        <CopyButton
          value={copied}
          labels={{
            copy: requestId ? text.copyRequestId : text.copyCode,
            copied: text.copied,
          }}
          className="size-6 shrink-0"
        />
      </div>
    </div>
  );
}

/**
 * A full-area error view: the message, "Try again" and "Go home", or, with
 * `signOut`, a "session expired" view that signs the user out on mount.
 */
export function ErrorComponent({
  message,
  labels,
  signOut,
  onRetry,
  homeHref = "/",
  showHomeButton = true,
  loginHref = "/login",
  signOutHref,
  missingPolicies,
  reference,
  className,
}: ErrorComponentProps) {
  const text = errorComponentLabels(labels);
  const router = useRouter();
  const sessionExpired = Boolean(signOut);
  const startedRef = React.useRef(false);

  // Signing out is a fire-once side effect of showing this view (no user
  // event to hang it on); the ref keeps StrictMode's second run from
  // repeating it. `signOut` usually redirects by itself; the replace covers
  // the case where it returns or fails instead.
  React.useEffect(() => {
    if (!signOut || startedRef.current) return;
    startedRef.current = true;
    void signOut({ redirectTo: loginHref })
      .catch(() => null)
      .then(() => router.replace(loginHref));
  }, [signOut, router, loginHref]);

  const handleHomeClick = (event: React.MouseEvent) => {
    if (!signOut) return;
    event.preventDefault();
    void signOut({ redirectTo: homeHref }).catch(() =>
      router.replace(homeHref)
    );
  };

  return (
    <section
      role="alert"
      className={cn(
        "flex h-full min-h-96 w-full items-center justify-center px-4 py-12",
        className
      )}
    >
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            {sessionExpired ? (
              <Clock aria-hidden="true" />
            ) : (
              <TriangleAlert aria-hidden="true" />
            )}
          </EmptyMedia>
          <EmptyTitle>
            {sessionExpired ? text.sessionExpiredTitle : text.title}
          </EmptyTitle>
          <EmptyDescription>
            {sessionExpired
              ? text.sessionExpiredDescription
              : message || text.unknownError}
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          {missingPolicies && missingPolicies.length > 0 ? (
            <ul
              aria-label={text.missingPolicies}
              className="flex flex-wrap justify-center gap-2"
            >
              {missingPolicies.map((policy) => (
                <li key={policy}>
                  <Badge variant="destructive" size="sm">
                    {policy}
                  </Badge>
                </li>
              ))}
            </ul>
          ) : null}
          <div className="flex flex-wrap justify-center gap-2">
            {sessionExpired ? (
              <Link
                href={loginHref}
                className={buttonVariants({ size: "sm" })}
                data-testid="error-component-login-now"
              >
                <LogIn aria-hidden="true" />
                <span>{text.logIn}</span>
              </Link>
            ) : (
              <Button
                type="button"
                onClick={() => (onRetry ? onRetry() : router.refresh())}
                size="sm"
                variant="outline"
                data-testid="error-component-try-again"
              >
                <RefreshCw aria-hidden="true" />
                <span>{text.tryAgain}</span>
              </Button>
            )}
            {showHomeButton ? (
              <Link
                href={homeHref}
                onClick={handleHomeClick}
                className={buttonVariants({ variant: "outline", size: "sm" })}
                data-testid="error-component-go-home"
              >
                <House aria-hidden="true" />
                <span>{text.goHome}</span>
              </Link>
            ) : null}
          </div>
        </EmptyContent>
        {sessionExpired ? null : (
          <ReferenceLine reference={reference} text={text} />
        )}
        {signOutHref && !sessionExpired ? (
          <Link
            href={signOutHref}
            className={cn(
              buttonVariants({ variant: "link", size: "sm" }),
              "text-muted-foreground"
            )}
            data-testid="error-component-sign-out"
          >
            {text.signOut}
          </Link>
        ) : null}
      </Empty>
    </section>
  );
}
