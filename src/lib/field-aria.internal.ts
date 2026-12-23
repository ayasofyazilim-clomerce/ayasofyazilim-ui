"use client";

import { createContext, useContext } from "react";

// Not public API: SchemaForm's widgets hand this to the pickers they are built
// on. The exports script skips `*.internal.ts`, so the file is built but has no
// subpath export.

export type FieldAria = {
  "aria-invalid"?: true;
  "aria-describedby"?: string;
};

/**
 * The state of the form field a picker stands for. Each picker puts it on the
 * control that takes the focus, inside its own markup.
 */
export const FieldAriaContext = createContext<FieldAria>({});
/** For content an app draws inside a picker: it is not the field's control. */
export const NO_FIELD_ARIA: FieldAria = {};
export const useFieldAria = () => useContext(FieldAriaContext);

/**
 * The library's controls turn red for `aria-invalid`. These classes keep the
 * focus colours of a control that had no `aria-invalid` before; its border
 * colour is `aria-invalid:border-*` at the place of use.
 */
export const KEEP_FOCUS_COLORS =
  "aria-invalid:focus-visible:border-ring aria-invalid:ring-ring/50 dark:aria-invalid:ring-ring/50";
/** The same with the border colour of an outline button. */
export const KEEP_OUTLINE_COLORS = `${KEEP_FOCUS_COLORS} aria-invalid:border-border dark:aria-invalid:border-input`;
