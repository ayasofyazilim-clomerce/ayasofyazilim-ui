"use client";

import * as React from "react";
import {
  CircleAlertIcon,
  DownloadIcon,
  ListFilterIcon,
  RotateCcwIcon,
  XIcon,
} from "lucide-react";

import {
  Alert,
  AlertDescription,
} from "@ayasofyazilim-clomerce/ui/components/alert";
import { Badge } from "@ayasofyazilim-clomerce/ui/components/badge";
import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@ayasofyazilim-clomerce/ui/components/dropdown-menu";
import {
  Sheet,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@ayasofyazilim-clomerce/ui/components/sheet";
import { Spinner } from "@ayasofyazilim-clomerce/ui/components/spinner";
import { ResponsiveSheetContent } from "@ayasofyazilim-clomerce/ui/custom/responsive-sheet";
import { useIsMobile } from "@ayasofyazilim-clomerce/ui/hooks/use-mobile";
import { fillTemplate } from "@ayasofyazilim-clomerce/ui/lib/fill-template";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";

type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

export interface ReportShellLabels {
  /** The button that opens the filters on a phone, and the sheet's title. */
  filters?: string;
  /** The same button when `filterCount` is above 0: `{0}` is the count. */
  filtersWithCount?: string;
  /** Names the button that closes the filters. */
  closeFilters?: string;
  /** The button that opens the download menu on a phone. */
  download?: string;
  /** Read out when a download starts: `{0}` is its label. */
  downloading?: string;
  /** Shown when a download fails and `downloadErrorText` is not given. */
  downloadFailed?: string;
  /** Names the button that closes a download's error. */
  dismissError?: string;
  /** The button of a part that failed to load. */
  retry?: string;
}

const DEFAULT_LABELS: Required<ReportShellLabels> = {
  filters: "Filters",
  filtersWithCount: "Filters ({0})",
  closeFilters: "Close",
  download: "Download",
  downloading: "Downloading {0}",
  downloadFailed: "The download failed. Try again.",
  dismissError: "Dismiss",
  retry: "Try again",
};

export interface ReportDownload {
  key: string;
  label: string;
}

export interface ReportShellProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  /** The title's heading level; the parts get the next one. Default `2`. */
  headingLevel?: HeadingLevel;
  /** The page's own filter controls, for all the parts. */
  filters?: React.ReactNode;
  /** How many filters are set, shown on the phone's button. Default `0`. */
  filterCount?: number;
  downloads?: ReportDownload[];
  /** A short text under the downloads, which also describes their buttons. */
  downloadsNote?: React.ReactNode;
  /** Starts a download. A returned promise keeps the button busy until it settles. */
  onDownload?: (key: string) => void | Promise<unknown>;
  /** The text of a failed download. The raw error goes nowhere else. */
  downloadErrorText?: (error: unknown, key: string) => string;
  /** Replaces any of the English texts. */
  labels?: ReportShellLabels;
  className?: string;
  children: React.ReactNode;
}

const ReportShellContext = React.createContext<{
  headingLevel: HeadingLevel;
  retryLabel: string;
} | null>(null);

const HEADING_CLASS =
  "text-foreground focus-visible:ring-ring m-0 rounded-sm font-semibold outline-none focus-visible:ring-2";

/** Whether a node is something to show: `0` is, an empty text or a boolean is not. */
const isShown = (node: React.ReactNode) =>
  node != null && node !== "" && typeof node !== "boolean";

/** One download at a time, its state kept here so that it survives a change of layout. */
function useDownloads(onDownload: ReportShellProps["onDownload"]) {
  const [running, setRunning] = React.useState<string | null>(null);
  const [failure, setFailure] = React.useState<{
    id: number;
    key: string;
    error: unknown;
  } | null>(null);
  // A ref, so that a second click before the next render is ignored too.
  const busy = React.useRef(false);
  const failures = React.useRef(0);

  const start = (key: string) => {
    if (busy.current) return;
    busy.current = true;
    setFailure(null);
    setRunning(key);
    const done = () => {
      busy.current = false;
      setRunning(null);
    };
    const fail = (error: unknown) => {
      done();
      // A new id remounts the alert, so the same text is read out again.
      failures.current += 1;
      setFailure({ id: failures.current, key, error });
    };
    try {
      const result = onDownload?.(key);
      if (result && typeof result.then === "function") result.then(done, fail);
      else done();
    } catch (error) {
      fail(error);
    }
  };

  return { running, failure, start, dismiss: () => setFailure(null) };
}

function Downloads({
  downloads,
  running,
  start,
  menuLabel,
  focusTitle,
  describedBy,
}: {
  downloads: ReportDownload[];
  running: string | null;
  start: (key: string) => void;
  menuLabel: string;
  focusTitle: () => void;
  describedBy?: string;
}) {
  const [menuOpen, setMenuOpen] = React.useState(false);
  const isMobile = useIsMobile();
  // Turned wide while open: the trigger is hidden, so the menu goes too.
  React.useEffect(() => {
    if (!isMobile) setMenuOpen(false);
  }, [isMobile]);
  const single = downloads.length === 1;
  const idle = running === null;
  const icon = (busy: boolean) =>
    busy ? <Spinner aria-hidden="true" /> : <DownloadIcon aria-hidden="true" />;

  return (
    <>
      <div className={cn("flex flex-wrap gap-2", !single && "max-md:hidden")}>
        {downloads.map(({ key, label }) => (
          <Button
            aria-busy={running === key || undefined}
            aria-describedby={describedBy}
            // Not `disabled`: the pressed button keeps the keyboard's focus.
            aria-disabled={!idle || undefined}
            className={cn(!idle && running !== key && "opacity-50")}
            key={key}
            onClick={() => start(key)}
            type="button"
            variant="outline"
          >
            {icon(running === key)}
            {label}
          </Button>
        ))}
      </div>
      {single ? null : (
        <DropdownMenu
          onOpenChange={(open) => setMenuOpen(open && idle)}
          open={menuOpen}
        >
          <DropdownMenuTrigger asChild>
            <Button
              aria-busy={!idle || undefined}
              aria-describedby={describedBy}
              aria-disabled={!idle || undefined}
              className="md:hidden"
              type="button"
              variant="outline"
            >
              {icon(!idle)}
              {menuLabel}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            onCloseAutoFocus={(event) => {
              if (isMobile) return;
              event.preventDefault();
              focusTitle();
            }}
          >
            {downloads.map(({ key, label }) => (
              <DropdownMenuItem key={key} onSelect={() => start(key)}>
                {label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </>
  );
}

/**
 * The frame of a report page: a title, the filters of the whole report, its
 * downloads and its parts. The page keeps the data, the filter values, the URL
 * and the calls.
 */
function ReportShell({
  title,
  subtitle,
  headingLevel = 2,
  filters,
  filterCount = 0,
  downloads = [],
  downloadsNote,
  onDownload,
  downloadErrorText,
  labels: labelsInput,
  className,
  children,
}: ReportShellProps) {
  const labels = { ...DEFAULT_LABELS, ...labelsInput };
  const Title = `h${headingLevel}` as const;
  const titleRef = React.useRef<HTMLHeadingElement>(null);
  const isMobile = useIsMobile();
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const { running, failure, start, dismiss } = useDownloads(onDownload);
  const hasFilters = Boolean(filters);
  const noteId = React.useId();
  const hasNote = isShown(downloadsNote) && downloads.length > 0;
  const runningLabel = downloads.find(({ key }) => key === running)?.label;
  const context = React.useMemo(
    () => ({ headingLevel, retryLabel: labels.retry }),
    [headingLevel, labels.retry],
  );

  return (
    <ReportShellContext.Provider value={context}>
      <div
        className={cn("flex min-w-0 flex-col gap-4", className)}
        data-slot="report-shell"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1 basis-48">
            <Title
              className={cn(HEADING_CLASS, "text-xl tracking-tight")}
              ref={titleRef}
              tabIndex={-1}
            >
              {title}
            </Title>
            {isShown(subtitle) ? (
              <div className="text-muted-foreground text-sm">{subtitle}</div>
            ) : null}
          </div>
          <div className="flex min-w-0 flex-col gap-1 md:items-end">
            <div className="flex flex-wrap gap-2">
              {hasFilters ? (
                <Sheet onOpenChange={setSheetOpen} open={sheetOpen}>
                  <SheetTrigger asChild>
                    <Button
                      className="md:hidden"
                      type="button"
                      variant="outline"
                    >
                      <ListFilterIcon aria-hidden="true" />
                      {filterCount > 0
                        ? fillTemplate(labels.filtersWithCount, filterCount)
                        : labels.filters}
                    </Button>
                  </SheetTrigger>
                  <ResponsiveSheetContent
                    aria-describedby={undefined}
                    closeLabel={labels.closeFilters}
                    onCloseAutoFocus={(event) => {
                      // Turned wide while open: the button is hidden now.
                      if (isMobile) return;
                      event.preventDefault();
                      titleRef.current?.focus();
                    }}
                  >
                    <SheetHeader>
                      <SheetTitle>{labels.filters}</SheetTitle>
                    </SheetHeader>
                    <div className="flex flex-wrap gap-2 px-4 pb-4">
                      {filters}
                    </div>
                  </ResponsiveSheetContent>
                </Sheet>
              ) : null}
              {downloads.length > 0 ? (
                <Downloads
                  downloads={downloads}
                  focusTitle={() => titleRef.current?.focus()}
                  describedBy={hasNote ? noteId : undefined}
                  menuLabel={labels.download}
                  running={running}
                  start={start}
                />
              ) : null}
            </div>
            {hasNote ? (
              <div
                className="text-muted-foreground max-w-64 text-xs break-words md:text-right"
                data-slot="report-shell-note"
                id={noteId}
              >
                {downloadsNote}
              </div>
            ) : null}
          </div>
        </div>
        {/* `aria-live` keeps an open menu from hiding the line from screen readers. */}
        <p aria-live="polite" className="sr-only" role="status">
          {runningLabel ? fillTemplate(labels.downloading, runningLabel) : null}
        </p>
        {failure ? (
          <Alert key={failure.id} variant="destructive">
            <CircleAlertIcon aria-hidden="true" />
            <AlertDescription className="flex items-start justify-between gap-2">
              <span>
                {downloadErrorText?.(failure.error, failure.key) ??
                  labels.downloadFailed}
              </span>
              <Button
                aria-label={labels.dismissError}
                onClick={() => {
                  dismiss();
                  titleRef.current?.focus();
                }}
                size="icon-xs"
                type="button"
                variant="ghost"
              >
                <XIcon aria-hidden="true" />
              </Button>
            </AlertDescription>
          </Alert>
        ) : null}
        {hasFilters ? (
          // CSS hides this on a phone, so the server's HTML is right there too.
          // Not drawn here while the sheet is open. A sheet that closes after a
          // turn still holds them until it has slid away.
          <div
            className="flex flex-wrap items-end gap-2 max-md:hidden"
            data-slot="report-shell-filters"
          >
            {isMobile || sheetOpen ? null : filters}
          </div>
        ) : null}
        {children}
      </div>
    </ReportShellContext.Provider>
  );
}

export interface ReportPartProps {
  /** The part's heading. Without it, give `aria-label`. */
  title?: React.ReactNode;
  "aria-label"?: string;
  count?: number | string;
  /** Default: one below the shell's, or `3` outside a shell. */
  headingLevel?: HeadingLevel;
  /** Takes the content's place while set. */
  error?: React.ReactNode;
  /** Without it there is no Retry button. */
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
  children: React.ReactNode;
}

/** One table, chart or other block of a report, with its own heading and error. */
function ReportPart({
  title,
  "aria-label": ariaLabel,
  count,
  headingLevel,
  error,
  onRetry,
  retryLabel,
  className,
  children,
}: ReportPartProps) {
  const shell = React.useContext(ReportShellContext);
  const level =
    headingLevel ??
    (Math.min((shell?.headingLevel ?? 2) + 1, 6) as HeadingLevel);
  const Title = `h${level}` as const;
  const titleId = React.useId();
  const sectionRef = React.useRef<HTMLElement>(null);
  const titleRef = React.useRef<HTMLHeadingElement>(null);
  const focused = React.useRef<Element | null>(null);
  const hasTitle = isShown(title);
  const hasError = isShown(error);
  const hasRetry = Boolean(onRetry);

  // The error takes the content's place or gives it back, or Retry goes. When
  // that removes the focused element, the heading takes the focus.
  React.useLayoutEffect(() => {
    const element = focused.current;
    if (!element || element.isConnected) return;
    focused.current = null;
    if (document.activeElement && document.activeElement !== document.body) {
      return;
    }
    (titleRef.current ?? sectionRef.current)?.focus();
  }, [hasError, hasRetry]);

  const badge =
    count === undefined ? null : (
      <Badge className="tabular-nums" variant="gray">
        {count}
      </Badge>
    );

  return (
    <section
      aria-label={hasTitle ? undefined : ariaLabel}
      aria-labelledby={hasTitle ? titleId : undefined}
      className={cn("flex min-w-0 flex-col gap-2", className)}
      data-slot="report-part"
      onBlur={(event) => {
        // The user left; an element that is removed is still connected here.
        if (!event.currentTarget.contains(event.relatedTarget)) {
          focused.current = null;
        }
      }}
      onFocus={(event) => {
        focused.current = event.target;
      }}
      ref={sectionRef}
      tabIndex={hasTitle ? undefined : -1}
    >
      {hasTitle ? (
        <Title
          className={cn(HEADING_CLASS, "flex items-center gap-2 text-base")}
          id={titleId}
          ref={titleRef}
          tabIndex={-1}
        >
          {title} {badge}
        </Title>
      ) : (
        badge
      )}
      {hasError ? (
        <Alert variant="destructive">
          <CircleAlertIcon aria-hidden="true" />
          <AlertDescription>
            <div>{error}</div>
            {onRetry ? (
              <Button
                onClick={onRetry}
                size="sm"
                type="button"
                variant="outline"
              >
                <RotateCcwIcon aria-hidden="true" />
                {retryLabel ?? shell?.retryLabel ?? DEFAULT_LABELS.retry}
              </Button>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : (
        children
      )}
    </section>
  );
}

export { ReportShell, ReportPart };
