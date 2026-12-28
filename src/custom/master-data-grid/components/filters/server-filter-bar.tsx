"use client";

import { Plus, X } from "lucide-react";
import {
  useCallback,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Button } from "../../../../components/button";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "../../../../components/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../../../../components/popover";
import { cn } from "../../../../lib/utils";
import { isDatePart } from "../../../date-picker/entry-check.internal";
import type { MasterDataGridConfig, ServerFilterConfig } from "../../types";
import {
  applyFilterToParams,
  clearFiltersFromParams,
} from "../../utils/server-filter-url";
import {
  chipFilters,
  datePickerTimeZone,
  formatFilterValue,
  readFilterValue,
  visibleFilters,
  type ServerFilterValue,
} from "../../utils/server-filter-utils";
import { getTranslations } from "../../utils/translation-utils";
import { scopedKey, urlPrefixOf } from "../../utils/url-scope";
import { useServerFilterQuery } from "../../hooks/use-server-filter-query";
import { type FilterDateProblem, FilterValueEditor } from "./filter-value-editor";

export interface ServerFilterBarProps<TData> {
  config: MasterDataGridConfig<TData>;
  navigate?: (url: string, options?: { replace?: boolean }) => void;
}

const BATCH_ON_CLOSE_TYPES = new Set<ServerFilterConfig["type"]>([
  "array",
  "string-array",
  "date",
  "date-range",
]);

// The date picker's zone sits in localStorage, which the server cannot read:
// the server and the hydrating render use UTC, then the chips re-render in the
// stored zone.
function subscribeToStorage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}
const serverDateTimeZone = () => "UTC";

function normalizedParams(
  params: URLSearchParams,
  exclude: string[] = []
): string {
  return [...params.entries()]
    .filter(([key]) => !exclude.includes(key))
    .map(([key, value]) => `${key}=${value}`)
    .sort()
    .join("&");
}

export function ServerFilterBar<TData>({
  config,
  navigate,
}: ServerFilterBarProps<TData>) {
  const { t, localization, urlState } = config;
  // Prefix mode reads and writes `<prefix>.<key>`; "none" mode reads and
  // commits the grid's own store and never navigates.
  const {
    query,
    push: pushParams,
    notifyReset,
  } = useServerFilterQuery(urlState, navigate);
  const prefix = urlPrefixOf(urlState);
  const skipKey = scopedKey("skipCount", prefix);
  const dateTimeZone = useSyncExternalStore(
    subscribeToStorage,
    datePickerTimeZone,
    serverDateTimeZone
  );

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<
    Record<string, ServerFilterValue | undefined>
  >({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  // The drafts state mirrors this ref, not the other way round: the popover's
  // close event carries no value, so its handler has to read the drafts that
  // exist now rather than the ones its render closed over.
  const draftsRef = useRef(drafts);

  /** Why the date in an open editor can't be applied, by filter. */
  const problemsRef = useRef<Record<string, FilterDateProblem | undefined>>({});

  const writeDraft = useCallback(
    (key: string, value: ServerFilterValue | undefined) => {
      draftsRef.current = { ...draftsRef.current, [key]: value };
      setDrafts(draftsRef.current);
    },
    []
  );

  const dropDraft = useCallback((key: string) => {
    if (!(key in draftsRef.current)) return;
    const next = { ...draftsRef.current };
    delete next[key];
    draftsRef.current = next;
    setDrafts(next);
  }, []);

  const dropAllDrafts = useCallback(() => {
    draftsRef.current = {};
    setDrafts(draftsRef.current);
  }, []);

  // The Search box draws its own filter; every other one is a chip.
  const filters = useMemo(
    () => chipFilters(config.serverFilters, config.enableSearch),
    [config.serverFilters, config.enableSearch]
  );

  const params = useMemo(() => new URLSearchParams(query), [query]);

  const applied = useMemo(
    () =>
      filters
        .map((filter) => ({
          filter,
          value: readFilterValue(filter, params, prefix),
        }))
        .filter(
          ({ filter, value }) =>
            value !== undefined ||
            filter.key in drafts ||
            // Just added: it has no value yet.
            filter.key === openKey
        ),
    [filters, params, drafts, openKey, prefix]
  );

  // skipCount (this grid's own) is excluded because applyFilterToParams always
  // drops it: a no-op edit must not silently send the user back to page one.
  const pushIfChanged = useCallback(
    (next: URLSearchParams) => {
      if (
        normalizedParams(next, [skipKey]) ===
        normalizedParams(params, [skipKey])
      ) {
        return;
      }
      pushParams(next);
    },
    [params, pushParams, skipKey]
  );

  /** Not another chip's: a click on that one opens it before this one closes. */
  const closeEditor = useCallback((key: string) => {
    setOpenKey((prev) => (prev === key ? null : prev));
  }, []);

  /** False when the filter's validator refuses the value: the editor stays open and says why. */
  const commit = useCallback(
    (filter: ServerFilterConfig, value: ServerFilterValue | undefined) => {
      if (filter.validator && value !== undefined && value !== "") {
        const result = filter.validator.safeParse(value);
        if (!result.success) {
          setErrors((prev) => ({
            ...prev,
            [filter.key]: result.error.issues[0]?.message ?? "",
          }));
          return false;
        }
      }
      setErrors((prev) => ({ ...prev, [filter.key]: "" }));
      dropDraft(filter.key);
      closeEditor(filter.key);
      pushIfChanged(applyFilterToParams(params, filter, value, prefix));
      return true;
    },
    [closeEditor, dropDraft, params, pushIfChanged, prefix]
  );

  const remove = useCallback(
    (filter: ServerFilterConfig) => {
      problemsRef.current[filter.key] = undefined;
      dropDraft(filter.key);
      setErrors((prev) => ({ ...prev, [filter.key]: "" }));
      setOpenKey(null);
      // Removing a chip that was only ever a draft changes no filter, and an
      // unguarded push there would still drop skipCount and refetch the grid.
      pushIfChanged(applyFilterToParams(params, filter, undefined, prefix));
    },
    [dropDraft, params, pushIfChanged, prefix]
  );

  if (!filters.length) return null;

  /** False when the editor has to stay open. */
  const leaveEditor = (filter: ServerFilterConfig) => {
    const problem = problemsRef.current[filter.key];
    if (problem) {
      setErrors((prev) => ({ ...prev, [filter.key]: problem.message }));
      return false;
    }
    const current = draftsRef.current;
    if (BATCH_ON_CLOSE_TYPES.has(filter.type) && filter.key in current) {
      return commit(filter, current[filter.key]);
    }
    // Every other type commits as it is edited, so any draft still
    // standing here was abandoned. Leaving it would keep the chip in
    // the bar showing nothing but its placeholder.
    closeEditor(filter.key);
    dropDraft(filter.key);
    setErrors((prev) => ({ ...prev, [filter.key]: "" }));
    return true;
  };

  /**
   * Before another chip or the list of filters opens: the popover of the open
   * one may not report that it closes, or only later.
   */
  const leaveOpenEditor = () => {
    const open = filters.find((filter) => filter.key === openKey);
    return !open || leaveEditor(open);
  };

  const unset = filters.filter(
    (filter) =>
      readFilterValue(filter, params, prefix) === undefined &&
      !(filter.key in drafts)
  );
  const hasApplied = filters.some(
    (filter) => readFilterValue(filter, params, prefix) !== undefined
  );

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {applied.map(({ filter, value }) => {
        const draft = filter.key in drafts ? drafts[filter.key] : value;
        const text =
          value === undefined
            ? ""
            : formatFilterValue(filter, value, localization, dateTimeZone);
        return (
          <Popover
            key={filter.key}
            open={openKey === filter.key}
            onOpenChange={(open) => {
              if (!open) leaveEditor(filter);
              else if (leaveOpenEditor()) setOpenKey(filter.key);
            }}
          >
            <div className="inline-flex h-7 items-stretch overflow-hidden rounded-full border bg-secondary text-xs">
              <PopoverTrigger asChild>
                <button
                  type="button"
                  data-testid={`server-filter-chip-${filter.key}`}
                  className="inline-flex min-w-0 items-center gap-1.5 px-2.5 hover:bg-muted"
                >
                  <span className="text-muted-foreground">
                    {filter.label}
                  </span>
                  <span
                    className={cn(
                      "max-w-[24ch] truncate font-semibold",
                      !text && "font-normal text-muted-foreground"
                    )}
                  >
                    {text || filter.placeholder}
                  </span>
                </button>
              </PopoverTrigger>
              <button
                type="button"
                data-testid={`server-filter-remove-${filter.key}`}
                aria-label={getTranslations("filter.removeAppliedFilter", t, {
                  filter: filter.label,
                })}
                className="border-l px-1.5 text-muted-foreground hover:bg-destructive hover:text-destructive-foreground"
                onClick={() => remove(filter)}
              >
                <X className="size-3" />
              </button>
            </div>
            <PopoverContent
              align="start"
              className="w-72"
              onEscapeKeyDown={() => {
                // Escape leaves a date, and any refused value, as it was applied.
                problemsRef.current[filter.key] = undefined;
                if (
                  filter.type === "date" ||
                  filter.type === "date-range" ||
                  errors[filter.key]
                )
                  dropDraft(filter.key);
              }}
              onKeyDownCapture={(event) => {
                if (event.key !== "Enter" || !isDatePart(event.target)) return;
                const problem = problemsRef.current[filter.key];
                // A whole `date` is applied by the editor's `onCommit`.
                if (problem || filter.type === "date-range") leaveEditor(filter);
                // Only here: taken on every try to leave, the focus would be
                // taken from the field or the dialog the user goes to.
                problem?.focus();
              }}
              onCloseAutoFocus={(event) => {
                // Taking the focus back would close what opened instead.
                if (paletteOpen || (openKey && openKey !== filter.key))
                  event.preventDefault();
              }}
            >
              <FilterValueEditor
                filter={filter}
                value={draft}
                locale={localization?.locale}
                error={errors[filter.key]}
                commitOnBlur
                t={t}
                onChange={(next) => writeDraft(filter.key, next)}
                onDateProblem={(problem) => {
                  const hadProblem = !!problemsRef.current[filter.key];
                  problemsRef.current[filter.key] = problem;
                  if (problem) {
                    dropDraft(filter.key);
                  } else if (hadProblem) {
                    setErrors((prev) => ({ ...prev, [filter.key]: "" }));
                  }
                }}
                onCommit={
                  BATCH_ON_CLOSE_TYPES.has(filter.type) &&
                  filter.type !== "date"
                    ? undefined
                    : (next) => commit(filter, next)
                }
              />
            </PopoverContent>
          </Popover>
        );
      })}

      <Popover
        open={paletteOpen}
        onOpenChange={(open) => {
          if (!open || leaveOpenEditor()) setPaletteOpen(open);
        }}
      >
        <PopoverTrigger asChild>
          <Button
            type="button"
            size="sm"
            variant="outline"
            data-testid="server-filter-add"
            className="h-7 border-dashed text-xs text-muted-foreground hover:text-foreground"
          >
            <Plus className="size-3" />
            {getTranslations("filter.addFilter", t)}
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="w-64 p-0"
          onCloseAutoFocus={(event) => event.preventDefault()}
        >
          <Command>
            <CommandInput
              placeholder={getTranslations("filter.selectColumn", t)}
            />
            <CommandList label={getTranslations("filter.addFilter", t)}>
              <CommandEmpty>
                {getTranslations("filter.selectColumn", t)}
              </CommandEmpty>
              {unset.map((filter) => (
                <CommandItem
                  key={filter.key}
                  value={filter.label}
                  data-testid={`server-filter-option-${filter.key}`}
                  onSelect={() => {
                    setPaletteOpen(false);
                    setOpenKey(filter.key);
                  }}
                >
                  {filter.label}
                </CommandItem>
              ))}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      {hasApplied && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          data-testid="server-filter-reset"
          className="ml-auto h-7 text-xs text-muted-foreground"
          onClick={() => {
            problemsRef.current = {};
            dropAllDrafts();
            setErrors({});
            setOpenKey(null);
            notifyReset();
            // The Search box's filter is cleared with the chips.
            pushParams(
              clearFiltersFromParams(
                params,
                visibleFilters(config.serverFilters),
                prefix
              )
            );
          }}
        >
          {getTranslations("filter.resetFilters", t)}
        </Button>
      )}
    </div>
  );
}
