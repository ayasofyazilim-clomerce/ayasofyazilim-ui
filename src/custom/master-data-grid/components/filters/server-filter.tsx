"use client";

import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import {
  Field,
  FieldGroup,
  FieldSet,
} from "@ayasofyazilim-clomerce/ui/components/field";
import { Loader2, RotateCcw, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { useServerFilterQuery } from "../../hooks/use-server-filter-query";
import { ServerFilterConfig } from "../../types";
import { clearFiltersFromParams } from "../../utils/server-filter-url";
import { activeServerSorting, sortingKey } from "../../utils/server-sorting";
import {
  searchBoxFilter,
  urlKeysOf,
  type ServerFilterValue,
} from "../../utils/server-filter-utils";
import {
  isPrefixUrlState,
  scopedKey,
  urlPrefixOf,
} from "../../utils/url-scope";
import { BaseMultiFilterDialogProps } from "./multi-filter-dialog";
import { type FilterDateProblem, FilterValueEditor } from "./filter-value-editor";
import {
  ScrollArea,
  ScrollBar,
} from "@ayasofyazilim-clomerce/ui/components/scroll-area";
import { getTranslations } from "../../utils";

type DateRangeValue = { from: string | undefined; to: string | undefined };

type FilterValue =
  | string
  | number
  | boolean
  | Array<string | boolean>
  | DateRangeValue
  | undefined;

type ParamsSource = Pick<URLSearchParams, "get" | "getAll">;

function seedValues(
  serverFilters: ServerFilterConfig[] | undefined,
  source: ParamsSource,
  prefix: string | undefined
): Record<string, FilterValue> {
  const initial: Record<string, FilterValue> = {};
  serverFilters?.forEach((filter) => {
    const key = scopedKey(filter.key, prefix);
    const val = source.get(key);
    if (filter.type === "array" || filter.type === "string-array") {
      initial[filter.key] = source.getAll(key);
    } else if (filter.type === "boolean") {
      initial[filter.key] =
        val === "true" ? true : val === "false" ? false : undefined;
    } else if (filter.type === "number") {
      initial[filter.key] = val ? Number(val) : undefined;
    } else if (filter.type === "date-range") {
      initial[filter.key] = {
        from: source.get(scopedKey(filter.keyFrom, prefix)) || undefined,
        to: source.get(scopedKey(filter.keyTo, prefix)) || undefined,
      };
    } else {
      initial[filter.key] = val || undefined;
    }
  });
  return initial;
}

/** This grid's filter keys and values in `source`, to notice a change. */
function filterSnapshot(
  serverFilters: ServerFilterConfig[] | undefined,
  source: ParamsSource,
  prefix: string | undefined
): string {
  return JSON.stringify(
    (serverFilters ?? [])
      .flatMap((filter) => urlKeysOf(filter, prefix))
      .map((key) => source.getAll(key))
  );
}

export function ServerFilterContent<TData>({
  config,
}: BaseMultiFilterDialogProps<TData>) {
  const { locale, urlState } = config;
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  // Its own transition, so the buttons wait for this panel's navigation only.
  const navigate = (url: string) =>
    startTransition(() => router.push(url, { scroll: false }));
  // Prefix mode reads and writes `<prefix>.<key>`. "none" mode reads and
  // commits the grid's own store and never pushes.
  const { query: sourceQuery, getQuery, push, notifyReset } =
    useServerFilterQuery(urlState);
  // The Search box draws its own filter: the panel neither shows nor writes it.
  const { serverFilters: allFilters, enableSearch } = config;
  const serverFilters = useMemo(() => {
    const box = searchBoxFilter(allFilters, enableSearch);
    return box ? allFilters?.filter((filter) => filter !== box) : allFilters;
  }, [allFilters, enableSearch]);
  const isLocal = urlState === "none";
  const prefix = urlPrefixOf(urlState);

  const [resetCount, setResetCount] = useState(0);

  const [localValues, setLocalValues] = useState<Record<string, FilterValue>>(
    () => seedValues(serverFilters, new URLSearchParams(sourceQuery), prefix)
  );

  const [errors, setErrors] = useState<Record<string, string>>({});
  /** Why a date in the panel can't be applied, by filter, and what Apply showed of it. */
  const dateProblems = useRef<Record<string, FilterDateProblem | undefined>>(
    {}
  );
  const [dateErrors, setDateErrors] = useState<Record<string, string>>({});

  // Prefix and "none" mode show what their source holds now: when this grid's
  // filters change there (Back, a link, another instance of this panel such as
  // the toolbar's popover), the panel re-reads them. A default grid keeps
  // today's read-once behaviour.
  const snapshot =
    isLocal || isPrefixUrlState(urlState)
      ? filterSnapshot(serverFilters, new URLSearchParams(sourceQuery), prefix)
      : "";
  const seededSnapshot = useRef(snapshot);
  useEffect(() => {
    if (seededSnapshot.current === snapshot) return;
    seededSnapshot.current = snapshot;
    setLocalValues(
      seedValues(serverFilters, new URLSearchParams(sourceQuery), prefix)
    );
    setErrors({});
    setDateErrors({});
    setResetCount((prev) => prev + 1);
  }, [snapshot, serverFilters, sourceQuery, prefix]);

  const onValueChange = useCallback(
    (filter: ServerFilterConfig, rawValue: FilterValue) => {
      let processedValue: FilterValue = rawValue;
      if (
        rawValue === "" ||
        (Array.isArray(rawValue) && rawValue.length === 0)
      ) {
        processedValue = undefined;
      }

      if (filter.validator) {
        if (processedValue !== undefined) {
          const result = filter.validator.safeParse(processedValue);
          setErrors((prev) => ({
            ...prev,
            [filter.key]: result.success
              ? ""
              : result.error.issues[0]?.message ||
                getTranslations("filter.invalidValue", config.t),
          }));
        } else {
          setErrors((prev) => ({ ...prev, [filter.key]: "" }));
        }
      }

      setLocalValues((prev) => ({ ...prev, [filter.key]: processedValue }));
    },
    [config.t]
  );

  if (!serverFilters) return null;

  const handleApply = () => {
    const params = new URLSearchParams(getQuery());
    let hasValidationError = false;
    const problems = serverFilters.flatMap(({ key }) => {
      const problem = dateProblems.current[key];
      return problem ? [{ ...problem, key }] : [];
    });
    setDateErrors(
      Object.fromEntries(problems.map(({ key, message }) => [key, message]))
    );

    serverFilters.forEach((filter) => {
      const val = localValues[filter.key];

      if (filter.type === "date-range") {
        const keyFrom = scopedKey(filter.keyFrom, prefix);
        const keyTo = scopedKey(filter.keyTo, prefix);
        params.delete(keyFrom);
        params.delete(keyTo);
        const rangeVal = val as DateRangeValue | undefined;
        if (rangeVal?.from) params.set(keyFrom, rangeVal.from);
        if (rangeVal?.to) params.set(keyTo, rangeVal.to);
        return;
      }

      const key = scopedKey(filter.key, prefix);
      params.delete(key);
      const isEmpty =
        val === undefined ||
        val === null ||
        val === "" ||
        (Array.isArray(val) && val.length === 0);

      if (!isEmpty) {
        if (filter.validator) {
          const result = filter.validator.safeParse(val);
          if (!result.success) {
            hasValidationError = true;
            setErrors((prev) => ({
              ...prev,
              [filter.key]: result.error.issues[0]?.message ||
                getTranslations("filter.invalidValue", config.t),
            }));
            return;
          }
        }
        if (Array.isArray(val)) {
          val.forEach((v) => params.append(key, String(v)));
        } else {
          params.set(key, String(val));
        }
      } else {
        setErrors((prev) => ({ ...prev, [filter.key]: "" }));
      }
    });
    problems[0]?.focus();
    if (hasValidationError || problems.length) return;
    params.delete(scopedKey("skipCount", prefix));
    push(params, { navigate });
  };

  const handleReset = () => {
    const initial: Record<string, FilterValue> = {};
    serverFilters.forEach((f) => {
      if (f.type === "array" || f.type === "string-array") {
        initial[f.key] = [];
      } else if (f.type === "date-range") {
        initial[f.key] = { from: undefined, to: undefined };
      } else {
        initial[f.key] = undefined;
      }
    });
    setLocalValues(initial);
    setErrors({});
    setDateErrors({});
    setResetCount((prev) => prev + 1);
    notifyReset();
    if (isLocal || isPrefixUrlState(urlState)) {
      // Clear only this grid's filters (the Search box's too) and page; other
      // grids keep theirs.
      push(
        clearFiltersFromParams(
          new URLSearchParams(getQuery()),
          allFilters ?? [],
          prefix
        ),
        { navigate }
      );
      return;
    }
    // Every key goes but the page size, which the grid would write back with a
    // second navigation, and its server sort, which is no filter.
    const next = new URLSearchParams();
    const current = new URLSearchParams(getQuery());
    const kept = ["maxResultCount"];
    if (activeServerSorting(config)) kept.push(sortingKey());
    kept.forEach((key) => {
      const value = current.get(key);
      if (value) next.set(key, value);
    });
    push(next, { navigate });
  };

  return (
    <FieldSet className="p-2">
      <ScrollArea className="pr-4">
        <ScrollBar />
        <FieldGroup className={"gap-3 max-h-80"}>
          {serverFilters.map((filter) => {
            if (filter.when === false) return null;
            return (
              <FilterValueEditor
                key={filter.key}
                filter={filter}
                value={localValues[filter.key] as ServerFilterValue | undefined}
                locale={locale}
                error={dateErrors[filter.key] || errors[filter.key]}
                resetSignal={resetCount}
                t={config.t}
                onChange={(next) => onValueChange(filter, next as FilterValue)}
                onDateProblem={(problem, isCorrection) => {
                  dateProblems.current[filter.key] = problem;
                  // The press on Apply is what corrects the day: without its
                  // text the button would move away from under it.
                  if (!problem && !isCorrection)
                    setDateErrors((prev) =>
                      prev[filter.key] ? { ...prev, [filter.key]: "" } : prev
                    );
                }}
                onCommit={
                  filter.type === "string" || filter.type === "number"
                    ? handleApply
                    : undefined
                }
              />
            );
          })}
        </FieldGroup>
      </ScrollArea>
      <Field orientation="horizontal" className="justify-center">
        <Button
          type="button"
          variant="ghost"
          onClick={handleReset}
          disabled={isPending}
        >
          <RotateCcw className="mr-2 h-4 w-4" />{" "}
          {getTranslations("filter.clear", config.t)}
        </Button>
        <Button type="button" onClick={handleApply} disabled={isPending}>
          {isPending ? (
            <Loader2 className="animate-spin" />
          ) : (
            <Search className="mr-2 h-4 w-4" />
          )}
          {getTranslations("filter.apply", config.t)}
        </Button>
      </Field>
    </FieldSet>
  );
}
