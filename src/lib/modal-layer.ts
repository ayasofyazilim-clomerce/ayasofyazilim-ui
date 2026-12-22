/**
 * Helpers for a tool that must work above a modal layer: a dialog or a drawer that makes the rest of the page inert.
 *
 * While such a layer is open, the page behind it does not hear the pointer (`pointer-events: none` on `body`), is hidden
 * from assistive technology (`aria-hidden` on what the layer's portal sits next to), cannot be reached by the keyboard
 * (the layer traps focus), and a press anywhere outside the layer closes it. Something that is added to the page while
 * the layer is open is not hidden, but it still loses focus to the layer and still closes it when it is pressed. These
 * helpers find the layer and keep a tool's own elements from being treated as "outside" it.
 *
 * They know the layers that the library's own `Dialog`, `AlertDialog`, `Sheet` and `Drawer` make, a native modal
 * `<dialog>` and anything that says `aria-modal="true"`. A layer that does neither is not found.
 */

/**
 * What a modal layer's content looks like. The slots are the ones the library's own components set; `aria-modal` and a
 * native `dialog` are the standard ways.
 */
export const MODAL_LAYER_SELECTOR = [
  '[data-slot="dialog-content"]',
  '[data-slot="alert-dialog-content"]',
  '[data-slot="sheet-content"]',
  '[data-slot="drawer-content"]',
  '[aria-modal="true"]',
  "dialog[open]",
].join(",");

function isModalDialogElement(element: Element): boolean {
  if (element.localName !== "dialog") return true;
  // `show()` opens a dialog that is not modal; only `showModal()` makes the rest of the page inert.
  try {
    return element.matches(":modal");
  } catch {
    // A browser (or a test DOM) that does not know `:modal`.
    return false;
  }
}

/** Whether a layer's content is open. A layer that is leaving (`data-state="closed"`) is already not one. */
function isOpen(element: Element): boolean {
  if (!element.isConnected) return false;
  if (element.getAttribute("data-state") === "closed") return false;
  return isModalDialogElement(element);
}

/**
 * The modal layers that are open, from the first to the last one in the page. A nested layer is later than the one it
 * was opened from. `ignore` leaves a layer out (a tool's own panel is a layer too, and is not the one to join).
 */
export function findModalLayers(
  doc: Document = document,
  ignore?: (layer: HTMLElement) => boolean
): HTMLElement[] {
  return Array.from(doc.querySelectorAll<HTMLElement>(MODAL_LAYER_SELECTOR)).filter(
    (element) => isOpen(element) && !(ignore?.(element) ?? false)
  );
}

/** The layer that is on top: the one the person is in. `null` when the page itself is live. */
export function findTopModalLayer(
  doc: Document = document,
  ignore?: (layer: HTMLElement) => boolean
): HTMLElement | null {
  const layers = findModalLayers(doc, ignore);
  return layers[layers.length - 1] ?? null;
}

/** The `z-index` of a layer's content, `0` when it has none. */
export function layerZIndex(layer: Element): number {
  const view = layer.ownerDocument.defaultView;
  const value = view ? Number.parseInt(view.getComputedStyle(layer).zIndex, 10) : 0;
  return Number.isFinite(value) ? value : 0;
}

/**
 * Events that the layer listens to on the document to decide that something outside it was pressed, scrolled or focused.
 * `focusout` is among them because the layer's focus trap takes focus that moves to something outside it as leaving, also
 * when it moves from one control of the tool to another.
 */
const STOPPED_EVENTS = [
  "pointerdown",
  "focusin",
  "focusout",
  "wheel",
  "touchmove",
] as const;

export interface ShieldOptions {
  /**
   * The element React listens on for what is rendered into `node`: the container of the portal (`document.body` for a
   * popover, the layer for something put inside it). The events are stopped there, after React has run its own handlers.
   * Default `node`, for a node that is the root React renders into.
   */
  host?: Element;
  /**
   * Act only while a modal layer is open: with none open, the events pass as if there were no shield, so a page without
   * a layer behaves as it does without one. Default `false`, for a node that is put inside a layer on purpose.
   */
  whileLayerOpen?: boolean;
}

/**
 * Keeps a layer from treating `node` as outside of itself: a press in it does not close the layer, scrolling in it is
 * not cancelled by the layer's scroll lock, and focus can move into it from the layer without being pulled back.
 *
 * - `pointerdown`, `focusin`, `focusout`, `wheel` and `touchmove` that are aimed at `node` stop at `host` (the layer
 *   listens for them on the document). The handlers of the tool's own components have run by then.
 * - A `focusout` that moves focus from outside `node` into it is stopped before anything else sees it (the event is
 *   aimed at the layer, so `host` is not on its path), so **the page's own `focusout` handlers (React's `onBlur`) do not run**
 *   for that one move. Focus that moves within `node`, or out of it, reaches the tool's own handlers as usual.
 *
 * Returns the function that takes the shield away.
 */
export function shieldFromModalLayer(
  node: Element,
  { host = node, whileLayerOpen = false }: ShieldOptions = {}
): () => void {
  // The node is not a layer of its own, whatever it renders: only a layer put in the page counts.
  const active = () =>
    !whileLayerOpen ||
    findTopModalLayer(node.ownerDocument, (layer) => node.contains(layer)) !== null;
  return shield((target) => node.contains(target), host, active);
}

/**
 * `shieldFromModalLayer` for content that a component puts on `body` by itself, such as a menu or a popover opened from
 * a node that is shielded: there is no node of its own to hold, so `covers` says which targets are the content's. It acts
 * whether or not a layer is open. Returns the function that takes the shield away.
 */
export function shieldPortaledContent(
  covers: (target: Node) => boolean,
  host: Element = document.body
): () => void {
  return shield(covers, host, () => true);
}

function shield(
  inside: (target: Node) => boolean,
  host: Element,
  active: () => boolean
): () => void {
  const stop = (event: Event) => {
    if (event.target instanceof Node && inside(event.target) && active()) {
      event.stopPropagation();
    }
  };
  for (const name of STOPPED_EVENTS) {
    host.addEventListener(name, stop, { passive: true });
  }
  const view = host.ownerDocument.defaultView;
  const onFocusOut = (event: FocusEvent) => {
    const to = event.relatedTarget;
    const from = event.target;
    if (
      to instanceof Node &&
      inside(to) &&
      !(from instanceof Node && inside(from)) &&
      active()
    ) {
      event.stopPropagation();
    }
  };
  view?.addEventListener("focusout", onFocusOut, true);
  return () => {
    for (const name of STOPPED_EVENTS) host.removeEventListener(name, stop);
    view?.removeEventListener("focusout", onFocusOut, true);
  };
}

const escapeClaims: Array<() => void> = [];
let escapeView: Window | null = null;

function onEscapeKey(event: KeyboardEvent) {
  if (event.key !== "Escape" || event.isComposing || event.defaultPrevented) return;
  const close = escapeClaims[escapeClaims.length - 1];
  if (!close) return;
  // A layer asks `defaultPrevented` before it closes on Escape, so nothing below the claimed one hears the key.
  event.preventDefault();
  close();
}

/**
 * Makes `close` the one that Escape calls while it is claimed, for something put above a modal layer that the layer does
 * not know about, such as a popover or a menu of another copy of Radix than the layer's (each copy knows only its own
 * layers, so the layer would take itself for the top one and close). The latest claim is the top: Escape calls its
 * `close` and no layer under it closes. It runs before the layers listen, on the window, and leaves a key that is part of
 * composing text (IME) or that something already took alone. Returns the function that gives the claim up.
 */
export function claimEscape(close: () => void, view: Window = window): () => void {
  escapeClaims.push(close);
  if (escapeClaims.length === 1) {
    escapeView = view;
    view.addEventListener("keydown", onEscapeKey, true);
  }
  return () => {
    const index = escapeClaims.lastIndexOf(close);
    if (index >= 0) escapeClaims.splice(index, 1);
    if (escapeClaims.length === 0 && escapeView) {
      escapeView.removeEventListener("keydown", onEscapeKey, true);
      escapeView = null;
    }
  };
}
