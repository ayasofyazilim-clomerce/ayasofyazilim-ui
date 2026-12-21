"use client";

import * as React from "react";

import type { PageNotesReplayLabelOverrides } from "@ayasofyazilim-clomerce/ui/custom/page-notes-replay";

export interface ShowPageNotesOptions {
  /** The number of the note to start at, as a card shows it. The first one when it is not one of them. */
  start?: number;
  /** The texts of the bar. Default English. */
  labels?: PageNotesReplayLabelOverrides;
  /** The attribute your app puts test ids in. Default `data-testid`. */
  testIdAttribute?: string;
  /** How long to keep looking for a note that is not on the page yet, in milliseconds. Default 10000. */
  searchFor?: number;
  /** Ends the replay when it is aborted. */
  signal?: AbortSignal;
}

const REPLAY = '[data-slot="page-notes-replay"]';

/**
 * When a call decided to show a replay (0 when none did). The replay is in the page a moment after that, so a second call
 * in the same tick (an effect that runs twice) is kept out by this, and afterwards by the replay itself. A claim that was
 * never released (the page took the replay out without closing it) is not believed for long.
 */
let claimedAt = 0;
const CLAIM_MS = 2000;

/**
 * Shows an item's notes on the page that is open: a bar and a numbered mark for each note that is on the page, one note at
 * a time, read only (see `PageNotesReplay`). Resolves `true` when the replay was shown and has been closed, and `false`
 * when there was nothing to show: `data` is not notes (`isPageNotesData`), it has none or more than 50, none of them was
 * made on this page, or `signal` was already aborted. It rejects only if the replay itself throws while it renders.
 *
 * It fetches nothing and reads no address. **The app decides whether to call it**: it reads the item's id from its own
 * address, fetches the item's notes file with the reader's own permission, and checks that the page that is open is the
 * one the item was sent from. A note is matched to the page by its path with the language segment (`/en/orders`), and
 * its element names and quoted text are in the sender's language, so open the sent-from address as it is, with no
 * redirect to the reader's language.
 *
 * The code of the replay (and the part of `findAnchor` it needs) is loaded when this is called, so importing it costs
 * little. Only one replay is open at a time: a second call answers `false`.
 */
export async function showPageNotes(
  data: unknown,
  options: ShowPageNotesOptions = {}
): Promise<boolean> {
  if (typeof document === "undefined" || options.signal?.aborted) return false;
  const [{ PageNotesReplay, replayableNotes }, { mountOverlay }] = await Promise.all([
    import("@ayasofyazilim-clomerce/ui/custom/page-notes-replay"),
    import("@ayasofyazilim-clomerce/ui/lib/mount-overlay"),
  ]);
  const notes = replayableNotes(data);
  if (!notes || options.signal?.aborted) return false;
  // Nothing is awaited between this check and the claim, so two calls cannot both pass it.
  if (document.querySelector(REPLAY) || (claimedAt !== 0 && Date.now() - claimedAt < CLAIM_MS)) {
    return false;
  }
  claimedAt = Date.now();
  // `shield`: when the page has a dialog or a drawer open, the layer does not take the replay for something outside it.
  try {
    await mountOverlay<void>(
      (done) => (
        <PageNotesReplay
          notes={notes}
          start={options.start}
          testIdAttribute={options.testIdAttribute}
          labels={options.labels}
          searchFor={options.searchFor}
          signal={options.signal}
          onClose={() => done()}
        />
      ),
      { shield: true }
    );
  } finally {
    claimedAt = 0;
  }
  return true;
}
