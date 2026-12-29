/**
 * When the header row runs out of room, its text gives way first: the brand
 * and the breadcrumb, cut with an ellipsis. Their flex-shrink is so far above
 * the right-hand group's 1 that the group's share stays under a hundredth of
 * a pixel until the text is cut to nothing. Only then do `headerContent` and,
 * after it, the group shrink, so an app's control there can cut its own label.
 * One exception: next to `headerContent`, from `lg`, the brand gives way after
 * it (see `app-shell-brand`).
 * The shell's buttons and `headerStart` never shrink.
 */
export const GIVES_WAY_FIRST = "shrink-1000000000000";

/**
 * `headerContent` gives way second: after the text, and before the right-hand
 * group, whose fixed buttons would run past the screen's edge if both shrank
 * alike. The steps between these factors are wide on purpose: a tenth of a
 * pixel lost early already puts an ellipsis on a label that fits. The slot is
 * `flex-auto`, not `flex-1`: a zero basis would leave it nothing next to a
 * long breadcrumb, with its content over the next button.
 */
export const GIVES_WAY_SECOND = "shrink-10000000";
