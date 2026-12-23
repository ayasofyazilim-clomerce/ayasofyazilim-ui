"use client";

import * as React from "react";

/**
 * Whether the dialog around the content is modal. `Dialog` and `Sheet` provide
 * it, because Radix does not tell the content.
 */
export const DialogModalContext = React.createContext(true);

/** The Radix content props that focus return listens to. */
type FocusReturnProps = {
  onFocus?: React.FocusEventHandler<HTMLDivElement>;
  onOpenAutoFocus?: (event: Event) => void;
  onCloseAutoFocus?: (event: Event) => void;
  onEscapeKeyDown?: (event: KeyboardEvent) => void;
  onInteractOutside?: (
    event: CustomEvent<{ originalEvent: PointerEvent | FocusEvent }>,
  ) => void;
};

/** An opener can be a shape in a drawing. */
type Place = HTMLElement | SVGElement;

/** The places each panel can return focus to, the best one first. */
const placesOfPanel = new WeakMap<Element, Place[]>();

// Radix puts menus and popovers in this wrapper. A popover's own role is
// "dialog", so the role cannot tell it from a dialog.
const LAYER = '[role="menu"], [data-radix-popper-content-wrapper] > *';
const DIALOG = '[role="dialog"], [role="alertdialog"]';
// Closing, or behind an open modal.
const OUT_OF_REACH =
  '[role="dialog"][data-state="closed"], [role="alertdialog"][data-state="closed"], [role="menu"][data-state="closed"], [aria-hidden="true"]';

/** The button that opened a menu or a popover. */
function buttonOf(layer: Element): HTMLElement | null {
  // A hover card has no id, so nothing can point to it.
  if (!layer.id) return null;
  const button = Array.from(
    document.querySelectorAll<HTMLElement>("[aria-controls]"),
  ).find((element) =>
    element.getAttribute("aria-controls")?.split(/\s+/).includes(layer.id),
  );
  if (button) return button;
  // A closing menu's button no longer has `aria-controls`, but the menu is
  // still named by it. On a popover this attribute names the title.
  const name = layer.matches('[role="menu"]')
    ? layer.getAttribute("aria-labelledby")
    : null;
  return name ? document.getElementById(name) : null;
}

/** The element that had focus, then what to use when it is gone. */
function findPlaces(from: EventTarget | null, panel: Element): Place[] {
  if (!(from instanceof HTMLElement || from instanceof SVGElement)) return [];
  if (from === document.body || panel.contains(from)) return [];
  const places: Place[] = [from];
  let place: Place = from;
  // A few levels cover nested submenus; the limit stops a loop in odd markup.
  for (let depth = 0; depth < 5; depth += 1) {
    const layer = place.closest(LAYER);
    const button = layer && buttonOf(layer);
    if (!button) break;
    places.push(button);
    place = button;
  }
  const outer = place.closest<HTMLElement>(DIALOG);
  // When `outer` is this panel (a popover in it was open first), this keeps
  // the places it already had.
  if (outer) places.push(outer, ...(placesOfPanel.get(outer) ?? []));
  return places;
}

/** True when nothing useful has focus: the page's body or a hidden panel. */
function isFocusLost(panel: HTMLElement): boolean {
  const active = document.activeElement;
  if (!active || active === document.body) return true;
  // React's <Activity> hides a sheet with its button still focused.
  return panel.contains(active) && panel.checkVisibility?.() === false;
}

function returnFocus(panel: HTMLElement) {
  if (!isFocusLost(panel)) return;
  for (const place of placesOfPanel.get(panel) ?? []) {
    if (!place.isConnected || place.closest(OUT_OF_REACH)) continue;
    place.focus({ preventScroll: true });
    if (document.activeElement === place) return;
  }
}

/**
 * Gives focus back when a dialog that has no Radix trigger closes. Radix then
 * focuses nothing, so focus would fall to the page's body. Spread the result on
 * the Radix content after its own props: the app's handlers run first, and
 * `preventDefault()` in `onCloseAutoFocus` turns this off.
 *
 * `modal` is the default for content that is always modal.
 */
export function useFocusReturn(props: FocusReturnProps, modal = true) {
  const interactedOutside = React.useRef(false);
  return {
    onOpenAutoFocus: (event: Event) => {
      const panel = event.currentTarget as HTMLElement;
      placesOfPanel.set(panel, findPlaces(document.activeElement, panel));
      props.onOpenAutoFocus?.(event);
    },
    onFocus: (event: React.FocusEvent<HTMLDivElement>) => {
      const panel = event.currentTarget;
      // An `autoFocus` field takes focus before Radix looks, and then Radix
      // sends no open event. The first focus event knows where focus was.
      if (!placesOfPanel.has(panel)) {
        placesOfPanel.set(panel, findPlaces(event.relatedTarget, panel));
      }
      // The person came back in, so the dialog stayed open.
      interactedOutside.current = false;
      props.onFocus?.(event);
    },
    onEscapeKeyDown: (event: KeyboardEvent) => {
      interactedOutside.current = false;
      props.onEscapeKeyDown?.(event);
    },
    onInteractOutside: (
      event: CustomEvent<{ originalEvent: PointerEvent | FocusEvent }>,
    ) => {
      props.onInteractOutside?.(event);
      if (!event.defaultPrevented) interactedOutside.current = true;
    },
    onCloseAutoFocus: (event: Event) => {
      props.onCloseAutoFocus?.(event);
      // A click on the page closed it: focus stays where the click put it, as
      // Radix does. In a modal the click was on the overlay.
      const leftByClick = !modal && interactedOutside.current;
      interactedOutside.current = false;
      if (event.defaultPrevented || leftByClick) return;
      const panel = event.currentTarget as HTMLElement;
      // After Radix's own handler, which focuses a trigger.
      queueMicrotask(() => returnFocus(panel));
    },
  };
}
