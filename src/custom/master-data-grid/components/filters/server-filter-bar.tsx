"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Plus, X } from "lucide-react";
import {
  useCallback,
  useEffect,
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
import type { MasterDataGridConfig, ServerFilterConfig } from "../../types";
import {
  applyFilterToParams,
  clearFiltersFromParams,
} from "../../utils/server-filter-url";
import {
  datePickerTimeZone,
  formatFilterValue,
  readFilterValue,
  visibleFilters,
  type ServerFilterValue,
} from "../../utils/server-filter-utils";
import { getTranslations } from "../../utils/translation-utils";
import { scopedKey, urlPrefixOf } from "../../utils/url-scope";
import { useLocalServerFilters } from "../../context/local-server-filters";
import { useGridNavigation } from "../../hooks/use-grid-navigation";
import { FilterValueEditor } from "./filter-value-editor";

export interface ServerFilterBarProps<TData> {
  config: MasterDataGridConfig<TData>;
  navigate?: (url: string, options?: { replace?: boolean }) => void;
}

const BATCH_ON_CLOSE_TYPES = new Set<ServerFilterConfig["type"]>([
  "array",
  "string-array",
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
  navigate: navigateProp,
}: ServerFilterBarProps<TData>) {
  const { t, localization, urlState } = config;
  // Prefix mode reads and writes `<prefix>.<key>`; "none" mode reads and
  // commits the grid's own store (useLocalServerFilters) and never navigates.
  const isLocal = urlState === "none";
  const localFilters = useLocalServerFilters();
  const prefix = urlPrefixOf(urlState);
  const skipKey = scopedKey("skipCount", prefix);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { navigate: ownNavigate } = useGridNavigation();
  const navigate = navigateProp ?? ownNavigate;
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

  const filters = useMemo(
    () => visibleFilters(config.serverFilters),
    [config.serverFilters]
  );

  // useSearchParams does not advance until the pushed navigation commits, which
  // on a server-paged grid means a round-trip to the backend. Until then the
  // bar's own last push is the truth: reading the URL instead would let a
  // second commit drop the first, and would blank a just-committed chip while
  // the palette re-offered it as unset. As soon as the URL moves off what it
  // held when we pushed, whatever landed wins, so paging, Back or a link is
  // never overruled by a stale optimistic value.
  //
  // In "none" mode the same query string comes from the grid's store instead,
  // written by the same helpers, and there is never a push pending.
  const urlQuery = isLocal
    ? localFilters?.query ?? ""
    : searchParams?.toString() ?? "";
  const pendingPush = useRef<{ from: string; to: string } | null>(null);
  const [, notePush] = useState(0);

  const pending = pendingPush.current;
  const query = pending && pending.from === urlQuery ? pending.to : urlQuery;

  useEffect(() => {
    const stale = pendingPush.current;
    if (stale && stale.from !== urlQuery) pendingPush.current = null;
  }, [urlQuery]);

  const params = useMemo(() => new URLSearchParams(query), [query]);

  const applied = useMemo(
    () =>
      filters
        .map((filter) => ({
          filter,
          value: readFilterValue(filter, params, prefix),
        }))
        .filter(
          (entry) => entry.value !== undefined || entry.filter.key in drafts
        ),
    [filters, params, drafts, prefix]
  );

  const pushParams = useCallback(
    (next: URLSearchParams) => {
      if (isLocal) {
        localFilters?.commit(next);
        return;
      }
      const nextQuery = next.toString();
      pendingPush.current = { from: urlQuery, to: nextQuery };
      notePush((seq) => seq + 1);
      navigate(nextQuery ? `${pathname}?${nextQuery}` : pathname);
    },
    [pathname, navigate, urlQuery, isLocal, localFilters]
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

  const commit = useCallback(
    (filter: ServerFilterConfig, value: ServerFilterValue | undefined) => {
      if (filter.validator && value !== undefined && value !== "") {
        const result = filter.validator.safeParse(value);
        if (!result.success) {
          setErrors((prev) => ({
            ...prev,
            [filter.key]: result.error.issues[0]?.message ?? "",
          }));
          return;
        }
      }
      setErrors((prev) => ({ ...prev, [filter.key]: "" }));
      dropDraft(filter.key);
      setOpenKey(null);
      pushIfChanged(applyFilterToParams(params, filter, value, prefix));
    },
    [dropDraft, params, pushIfChanged, prefix]
  );

  const remove = useCallback(
    (filter: ServerFilterConfig) => {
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
              if (open) {
                setOpenKey(filter.key);
                return;
              }
              const current = draftsRef.current;
              if (BATCH_ON_CLOSE_TYPES.has(filter.type) && filter.key in current) {
                commit(filter, current[filter.key]);
                return;
              }
              // Every other type commits as it is edited, so any draft still
              // standing here was abandoned. Leaving it would keep the chip in
              // the bar showing nothing but its placeholder.
              setOpenKey(null);
              dropDraft(filter.key);
              setErrors((prev) => ({ ...prev, [filter.key]: "" }));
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
            <PopoverContent align="start" className="w-72">
              <FilterValueEditor
                filter={filter}
                value={draft}
                locale={localization?.locale}
                error={errors[filter.key]}
                commitOnBlur
                t={t}
                onChange={(next) => writeDraft(filter.key, next)}
                onCommit={
                  BATCH_ON_CLOSE_TYPES.has(filter.type)
                    ? undefined
                    : (next) => commit(filter, next)
                }
              />
            </PopoverContent>
          </Popover>
        );
      })}

      <Popover open={paletteOpen} onOpenChange={setPaletteOpen}>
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
            <CommandList>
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
                    writeDraft(filter.key, undefined);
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
            dropAllDrafts();
            setErrors({});
            setOpenKey(null);
            pushParams(clearFiltersFromParams(params, filters, prefix));
          }}
        >
          {getTranslations("filter.resetFilters", t)}
        </Button>
      )}
    </div>
  );
}
