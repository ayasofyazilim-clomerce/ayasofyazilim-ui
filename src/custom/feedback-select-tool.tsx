"use client";

import { MousePointerClickIcon } from "lucide-react";
import * as React from "react";

import type { FeedbackAttachmentTool } from "@ayasofyazilim-clomerce/ui/custom/feedback-launcher";
import type { PageNotesOverlayLabelOverrides } from "@ayasofyazilim-clomerce/ui/custom/page-notes-overlay";
import type {
  PageNotesData,
  PageNotesWords,
} from "@ayasofyazilim-clomerce/ui/lib/page-notes";
import type { PictureFileOptions } from "@ayasofyazilim-clomerce/ui/lib/region-capture";
import type { FrameOptions } from "@ayasofyazilim-clomerce/ui/lib/screen-capture";

export interface SelectOnPageToolOptions
  extends Pick<PictureFileOptions, "types" | "maxBytes" | "fileNamePrefix"> {
  /** Default `"select-on-page"`. */
  id?: string;
  /** The button's text, also read by screen readers. Default `"Select on page"`. */
  label?: string;
  /** The button's icon. Default a pointer. */
  icon?: React.ReactNode;
  /**
   * The id of the detail the notes are kept in, so the chip under the text box belongs to this tool. Default
   * `"page-notes"`.
   */
  detailId?: string;
  /** The chip's text, from how many notes there are. Default `"1 note on the page"`, `"3 notes on the page"`. */
  chipLabel?: (count: number) => string;
  /** The attribute your app puts test ids in. Default `data-testid`. */
  testIdAttribute?: string;
  /** The most notes in one item. Default 10. */
  maxNotes?: number;
  /** The most characters in one note. Default 500. */
  noteMaxLength?: number;
  /** The fixed words of the text that is sent ("Notes", "area", "covering" …). Default English. */
  words?: Partial<PageNotesWords>;
  /** The texts of the overlay. Default English. */
  labels?: PageNotesOverlayLabelOverrides;
  /**
   * Offer a tick on each note for a picture of the part of the page it is about. It is offered only in a browser that can
   * crop a screen capture to an element (Chromium) and while the strip has room. Default `true`. The picture joins the
   * strip as an ordinary image, so pass the launcher's `acceptedImageTypes` as `types` and `maxImageBytes` as
   * `maxBytes`, as for the snip tool.
   */
  offerPicture?: boolean;
  /** How the frame is taken from the shared tab. The defaults suit a person; tests set them to zero. */
  frame?: FrameOptions;
}

function defaultChipLabel(count: number): string {
  return count === 1 ? "1 note on the page" : `${count} notes on the page`;
}

/**
 * A toolbar button for the feedback launcher's `attachmentTools` that lets a person point at things on the live page and
 * write a note on each: an element, a piece of text or an area. The notes go with the item as a block of plain text under
 * the person's own words, and as data in the draft.
 *
 * **Send `composeFeedbackText(draft)` (from `lib/feedback-compose`), not `draft.text`**, or the notes are left out.
 *
 * The overlay and the notes library are loaded the first time the button is pressed, so an app that offers the tool pays
 * for little more than this file until then.
 */
export function createSelectOnPageTool(
  options: SelectOnPageToolOptions = {}
): FeedbackAttachmentTool {
  const {
    id = "select-on-page",
    label = "Select on page",
    icon = <MousePointerClickIcon aria-hidden />,
    detailId = "page-notes",
    chipLabel = defaultChipLabel,
  } = options;
  return {
    id,
    label,
    icon,
    // It makes text, not files, so it stays on when the strip of pictures is full.
    needsFileRoom: false,
    async run(context) {
      context.hidePanel();
      const [{ PageNotesOverlay }, { mountOverlay }, notes] = await Promise.all([
        import("@ayasofyazilim-clomerce/ui/custom/page-notes-overlay"),
        import("@ayasofyazilim-clomerce/ui/lib/mount-overlay"),
        import("@ayasofyazilim-clomerce/ui/lib/page-notes"),
      ]);
      const words: PageNotesWords = {
        ...notes.DEFAULT_PAGE_NOTES_WORDS,
        ...options.words,
      };
      // Editing from the chip: the notes made before are in the draft, and are shown again.
      const earlier = context.details.find((detail) => detail.id === detailId)?.data;
      const initial = notes.isPageNotesData(earlier) ? earlier : null;
      // `shield`: when the person is in a dialog or a drawer, the layer does not take the tool for something outside it.
      const made = await mountOverlay<{
        data: PageNotesData;
        pictures: File[];
      } | null>(
        (done) => (
          <PageNotesOverlay
            initial={initial}
            textBudget={context.textBudget}
            maxNotes={options.maxNotes}
            noteMaxLength={options.noteMaxLength}
            testIdAttribute={options.testIdAttribute}
            words={words}
            labels={options.labels}
            picture={
              options.offerPicture === false
                ? undefined
                : {
                    room: context.filesLeft,
                    types: options.types,
                    maxBytes: options.maxBytes,
                    fileNamePrefix: options.fileNamePrefix,
                    frame: options.frame,
                  }
            }
            onDone={(data, pictures = []) =>
              done(data ? { data, pictures } : null)
            }
          />
        ),
        { shield: true }
      );
      if (!made) return null;
      const result = made.data;
      // No notes left: the chip goes.
      if (result.notes.length === 0) return { details: [] };
      const fit = notes.fitNotes(result, context.textBudget, words);
      // The overlay does not accept a note that would not fit, so this is a bug if it happens; the launcher says so.
      if (!fit) throw new Error("The notes do not fit in the message.");
      return {
        // A picture made for a note joins the strip like any image; each note names its own in the text.
        ...(made.pictures.length > 0 ? { files: made.pictures } : {}),
        details: [
          {
            id: detailId,
            label: chipLabel(result.notes.length),
            text: fit.text,
            data: result,
          },
        ],
      };
    },
  };
}
