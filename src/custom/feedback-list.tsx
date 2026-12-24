"use client";

import * as React from "react";
import Link from "next/link";

import { Badge } from "@ayasofyazilim-clomerce/ui/components/badge";
import { FeedbackSenderChip } from "@ayasofyazilim-clomerce/ui/custom/feedback-sender-chip";
import {
  EmptyCell,
  MasterDataGrid,
  useMasterDataGridResources,
  type JSONSchema,
  type MasterDataGridConfig,
  type MasterDataGridResources,
  type ServerFilterConfig,
} from "@ayasofyazilim-clomerce/ui/custom/master-data-grid";
import {
  isFeedbackAuthor,
  type FeedbackAccess,
  type FeedbackView,
} from "@ayasofyazilim-clomerce/ui/lib/feedback-access";
import {
  feedbackModuleLabel,
  feedbackStatusLook,
  type FeedbackListItem,
  type FeedbackOption,
} from "@ayasofyazilim-clomerce/ui/lib/feedback-item";
import {
  DEFAULT_FEEDBACK_LIST_LABELS,
  type FeedbackLabelsInput,
  type FeedbackListLabels,
} from "@ayasofyazilim-clomerce/ui/lib/feedback-labels";
import { mergeFeedbackLabels } from "../lib/feedback-labels.internal";
import {
  FEEDBACK_STATUSES,
  FEEDBACK_VISIBILITIES,
  feedbackListHref,
  isFeedbackId,
  type FeedbackListQuery,
  type FeedbackStatus,
  type FeedbackVisibility,
} from "@ayasofyazilim-clomerce/ui/lib/feedback-list-query";
import { fillTemplate } from "@ayasofyazilim-clomerce/ui/lib/fill-template";
import type { Localization } from "@ayasofyazilim-clomerce/ui/lib/format-date";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";

/** No prop is a function, so a server page can render the list directly. */
export interface FeedbackListProps {
  /** The page of items to show. */
  items: FeedbackListItem[];
  /** How many items the query matches on every page. */
  totalCount: number;
  /** From `feedbackAccess`. */
  access: FeedbackAccess;
  /** From `feedbackListQuery`, as is `query`. */
  view: FeedbackView;
  query: FeedbackListQuery;
  /** The list's path, such as `/en/feedback`. An item opens at `${basePath}/${id}`. */
  basePath: string;
  /** The signed-in user's id: their rows say "You". */
  currentUserRef?: string | null;
  localization: Localization;
  /** The Module filter, and the names in the Module column. */
  moduleOptions?: FeedbackOption[];
  /** The Organisation filter, for a user who sees every organisation. */
  organisationOptions?: FeedbackOption[];
  labels?: FeedbackLabelsInput<FeedbackListLabels>;
  /** The grid's own texts, over those of a `MasterDataGridResourcesProvider`. */
  gridResources?: Partial<MasterDataGridResources>;
  /** Beside the views. */
  actions?: React.ReactNode;
  /** Between the hint and the table. */
  notice?: React.ReactNode;
}

const SCHEMA: JSONSchema = {
  type: "object",
  properties: {
    status: { type: "string", enum: [...FEEDBACK_STATUSES] },
    title: { type: "string" },
    creatorDisplayName: { type: "string" },
    tenantName: { type: "string" },
    module: { type: "string" },
    visibility: { type: "string", enum: [...FEEDBACK_VISIBILITIES] },
    imageCount: { type: "integer" },
    creationTime: { type: "string", format: "date-time" },
  },
};

/** The filters a sender's link and the chip keep. The Shared view sets its own visibility. */
const filtersToKeep = (view: FeedbackView, query: FeedbackListQuery) => ({
  status: query.status,
  module: query.module,
  visibility: view === "shared" ? undefined : query.visibility,
  filterTenantId: query.filterTenantId,
});

/** The sender the user chose; Mine has its own. */
const chosenSender = (view: FeedbackView, query: FeedbackListQuery) =>
  view === "mine" ? undefined : query.filterCreatorUserId;

function columnsOf(view: FeedbackView): (keyof FeedbackListItem)[] {
  return [
    "status",
    "title",
    ...(view === "mine" ? [] : (["creatorDisplayName"] as const)),
    ...(view === "all" ? (["tenantName"] as const) : []),
    "module",
    "visibility",
    "imageCount",
    "creationTime",
  ];
}

/**
 * The grid's configuration alone, for an app with its own wrapper around
 * `MasterDataGrid`. Client code only. Key that grid by `view`: a grid keeps the
 * columns it started with. A grid provider's texts are not read here; pass them
 * as `gridResources`.
 */
export function feedbackListGridConfig({
  totalCount,
  access,
  view,
  query,
  basePath,
  currentUserRef,
  localization,
  moduleOptions = [],
  organisationOptions = [],
  labels,
  gridResources,
}: Omit<
  FeedbackListProps,
  "items" | "actions" | "notice"
>): MasterDataGridConfig<FeedbackListItem> {
  const text = mergeFeedbackLabels(DEFAULT_FEEDBACK_LIST_LABELS, labels);
  const columns = columnsOf(view);
  const keep = filtersToKeep(view, query);
  const isFiltered =
    Object.values(keep).some(Boolean) || Boolean(chosenSender(view, query));
  const emptyText = view === "mine" ? text.emptyMine : text.empty;

  const select = (
    key: string,
    label: string,
    options: FeedbackOption[]
  ): ServerFilterConfig => ({
    type: "select",
    key,
    label,
    placeholder: text.filters.any,
    options,
  });
  const serverFilters = [
    select(
      "status",
      text.filters.status,
      FEEDBACK_STATUSES.map((value) => ({ value, label: text.statuses[value] }))
    ),
  ];
  if (moduleOptions.length > 0) {
    serverFilters.push(select("module", text.filters.module, moduleOptions));
  }
  if (view !== "shared") {
    serverFilters.push(
      select(
        "visibility",
        text.filters.visibility,
        FEEDBACK_VISIBILITIES.map((value) => ({
          value,
          label: text.visibilities[value],
        }))
      )
    );
  }
  if (access.canFilterByOrganisation && organisationOptions.length > 0) {
    serverFilters.push(
      select("filterTenantId", text.filters.organisation, organisationOptions)
    );
  }

  return {
    schema: SCHEMA,
    columnVisibility: { mode: "show", columns },
    columnOrder: columns,
    localization,
    // Not every key: the grid falls back to English key by key, except for the
    // count's "Total", which a translated grid must not get in English.
    t: {
      ...gridResources,
      "column.status": text.columns.status,
      "column.title": text.columns.message,
      "column.creatorDisplayName": text.columns.sender,
      "column.tenantName": text.columns.organisation,
      "column.module": text.columns.module,
      "column.visibility": text.columns.visibility,
      "column.imageCount": text.columns.images,
      "column.creationTime": text.columns.sent,
      "table.noResults": isFiltered ? text.noResults : emptyText,
    } as MasterDataGridResources,
    // The service has a fixed order (newest first) and no search or export.
    enableSorting: false,
    enableSearch: false,
    enableExport: false,
    // A column's own filter would search only the page that is loaded.
    enableFiltering: false,
    rowCount: totalCount,
    serverFilters,
    getRowId: (row, index) => row.id ?? String(index),
    customRenderers: {
      status: ({ row }) => {
        const { status } = row.original;
        return (
          <Badge variant={feedbackStatusLook(status).badge}>
            {text.statuses[status as FeedbackStatus] ?? status}
          </Badge>
        );
      },
      title: ({ row }) => {
        const { id, title, text: message } = row.original;
        return (
          <div className="flex min-w-0 max-w-sm flex-col gap-0.5">
            {access.canOpenItem && id ? (
              <Link
                href={`${basePath}/${encodeURIComponent(id)}`}
                dir="auto"
                className="truncate font-medium hover:underline"
                data-testid="feedback-open"
              >
                {title}
              </Link>
            ) : (
              <span dir="auto" className="truncate font-medium">
                {title}
              </span>
            )}
            {/* The title is made from the start of the message, so a short
                message is its own title: say it once. */}
            {message && message.trim() !== title?.trim() ? (
              <span
                dir="auto"
                className="text-muted-foreground line-clamp-2 whitespace-normal text-sm"
              >
                {message}
              </span>
            ) : null}
          </div>
        );
      },
      creatorDisplayName: ({ row }) => {
        const { creatorUserRef, creatorDisplayName } = row.original;
        if (isFeedbackAuthor(currentUserRef, creatorUserRef)) {
          return <span className="font-medium">{text.you}</span>;
        }
        if (!creatorDisplayName) return <EmptyCell />;
        if (!creatorUserRef || !isFeedbackId(creatorUserRef)) {
          return (
            <span
              dir="auto"
              title={creatorDisplayName}
              className="block w-fit max-w-56 truncate"
            >
              {creatorDisplayName}
            </span>
          );
        }
        const label = fillTemplate(text.filterBySender, creatorDisplayName);
        return (
          <Link
            href={feedbackListHref({
              basePath,
              view,
              keep: { ...keep, filterCreatorUserId: creatorUserRef },
            })}
            dir="auto"
            title={label}
            aria-label={label}
            data-testid="feedback-sender-link"
            className="block w-fit max-w-56 truncate hover:underline"
          >
            {creatorDisplayName}
          </Link>
        );
      },
      tenantName: ({ row }) =>
        row.original.tenantName ? (
          <span
            dir="auto"
            title={row.original.tenantName}
            className="block w-fit max-w-56 truncate"
          >
            {row.original.tenantName}
          </span>
        ) : (
          <EmptyCell />
        ),
      module: ({ row }) =>
        row.original.module ? (
          <span>{feedbackModuleLabel(moduleOptions, row.original.module)}</span>
        ) : (
          <EmptyCell />
        ),
      visibility: ({ row }) => {
        const { visibility } = row.original;
        return (
          <Badge variant="outline">
            {text.visibilities[visibility as FeedbackVisibility] ?? visibility}
          </Badge>
        );
      },
      imageCount: ({ row }) =>
        row.original.imageCount ? (
          <span>{row.original.imageCount}</span>
        ) : (
          <EmptyCell />
        ),
    },
  };
}

/**
 * The views as links: each has an address, so it opens in a new tab and
 * survives a reload. Another view starts with no filters.
 */
export function FeedbackViewSwitch({
  access,
  view,
  basePath,
  labels,
}: Pick<FeedbackListProps, "access" | "view" | "basePath" | "labels">) {
  const text = mergeFeedbackLabels(DEFAULT_FEEDBACK_LIST_LABELS, labels);
  return (
    <nav aria-label={text.viewsLabel}>
      <ul className="bg-muted inline-flex max-w-full flex-wrap gap-1 rounded-md p-1">
        {access.views.map((candidate) => (
          <li key={candidate}>
            <Link
              href={feedbackListHref({ basePath, view: candidate })}
              aria-current={candidate === view ? "page" : undefined}
              data-testid={`feedback-view-${candidate}`}
              className={cn(
                "block rounded-sm px-3 py-1.5 text-sm font-medium",
                candidate === view
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {text.views[candidate]}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** The feedback list: its views, what the current one holds, and the table with its filters. */
export function FeedbackList({
  items,
  actions,
  notice,
  ...options
}: FeedbackListProps) {
  const { access, view, query, basePath, labels, gridResources } = options;
  const text = mergeFeedbackLabels(DEFAULT_FEEDBACK_LIST_LABELS, labels);
  const providerResources = useMasterDataGridResources();
  const sender = chosenSender(view, query);
  // The service gives no list of senders, so the name comes from a row.
  const senderName =
    sender &&
    (isFeedbackAuthor(options.currentUserRef, sender)
      ? text.you
      : items.find((item) => item.creatorUserRef === sender)
          ?.creatorDisplayName);
  const showViews = access.views.length > 1;

  return (
    <div className="flex flex-col gap-4">
      {showViews || actions ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {showViews ? (
            <FeedbackViewSwitch
              access={access}
              view={view}
              basePath={basePath}
              labels={labels}
            />
          ) : null}
          {actions ? <div className="ms-auto">{actions}</div> : null}
        </div>
      ) : null}
      <p className="text-muted-foreground text-sm">{text.hints[view]}</p>
      {notice}
      {/* The grid's own reset clears only its own filters, not the sender. */}
      {sender ? (
        <FeedbackSenderChip
          text={
            senderName
              ? fillTemplate(text.sentBy, senderName)
              : text.sentByUnknown
          }
          clearLabel={text.clearSender}
          clearHref={feedbackListHref({
            basePath,
            view,
            keep: filtersToKeep(view, query),
          })}
        />
      ) : null}
      <MasterDataGrid
        // The grid keeps the columns it started with, and each view has its own.
        key={view}
        data={items}
        config={feedbackListGridConfig({
          ...options,
          gridResources: { ...providerResources, ...gridResources },
        })}
      />
    </div>
  );
}
