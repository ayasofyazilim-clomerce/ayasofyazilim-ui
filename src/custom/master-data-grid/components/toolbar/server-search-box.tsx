"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Input } from "../../../../components/input";
import { useServerFilterQuery } from "../../hooks/use-server-filter-query";
import type { GridUrlState, MasterDataGridResources } from "../../types";
import { applyFilterToParams } from "../../utils/server-filter-url";
import {
  readFilterValue,
  type SearchBoxFilter,
} from "../../utils/server-filter-utils";
import { getTranslations } from "../../utils/translation-utils";
import { urlPrefixOf } from "../../utils/url-scope";

const SEARCH_DELAY_MS = 300;

interface ServerSearchBoxProps {
  filter: SearchBoxFilter;
  urlState?: GridUrlState;
  t?: MasterDataGridResources;
}

/** The Search box of a filter with `searchBox: true`: it sets that filter. */
export function ServerSearchBox({ filter, urlState, t }: ServerSearchBoxProps) {
  const prefix = urlPrefixOf(urlState);
  const { query, getQuery, push, resetCount } = useServerFilterQuery(urlState);
  const errorId = useId();

  const readText = (from: string) =>
    String(readFilterValue(filter, new URLSearchParams(from), prefix) ?? "");
  const applied = readText(query);

  const [text, setText] = useState(applied);
  const [error, setError] = useState("");
  // Set from a keystroke until its text is sent: the user is still typing.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => stopTimer, []);

  // Follow the address (Back, Forward, a link), but never over text that is
  // still being typed, nor over the spaces around text that is already sent.
  useEffect(() => {
    if (timer.current) return;
    setText((current) => (current.trim() === applied ? current : applied));
    setError("");
  }, [applied]);

  // Reset filters also drops text that was not sent: still typed, or invalid.
  const seenReset = useRef(resetCount);
  useEffect(() => {
    if (seenReset.current === resetCount) return;
    seenReset.current = resetCount;
    stopTimer();
    setText("");
    setError("");
  }, [resetCount]);

  const send = (raw: string) => {
    stopTimer();
    const value = raw.trim();
    if (value && filter.validator) {
      const result = filter.validator.safeParse(value);
      if (!result.success) {
        setError(
          result.error.issues[0]?.message ||
            getTranslations("filter.invalidValue", t),
        );
        return;
      }
    }
    setError("");
    const current = getQuery();
    if (readText(current) === value) return;
    // `replace`: Back leaves the search, it does not step through its letters.
    push(
      applyFilterToParams(new URLSearchParams(current), filter, value, prefix),
      { replace: true },
    );
  };

  return (
    <div className="flex w-full flex-col gap-1 md:max-w-sm">
      <Input
        aria-label={filter.label}
        placeholder={filter.placeholder}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className="h-8"
        value={text}
        onChange={(event) => {
          const next = event.target.value;
          setText(next);
          stopTimer();
          timer.current = setTimeout(() => send(next), SEARCH_DELAY_MS);
        }}
        onKeyDown={(event) => {
          // Enter that confirms an IME composition is not a search.
          if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
          event.preventDefault();
          send(event.currentTarget.value);
        }}
      />
      {error && (
        <p id={errorId} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
