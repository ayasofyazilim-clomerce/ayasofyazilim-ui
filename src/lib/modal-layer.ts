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

/** The events a shield can stop: the ones that a layer listens to on the document (see `STOPPED_EVENTS`). */
export type ShieldedEvent = (typeof STOPPED_EVENTS)[number];

/** What a node that is a modal layer itself needs kept from the layer under it: focus, not presses. */
export const FOCUS_EVENTS: readonly ShieldedEvent[] = ["focusin", "focusout"];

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
  /**
   * Which of the events to stop. Default all five. A node that is a modal layer of its own (a sheet put above the layer)
   * takes only `FOCUS_EVENTS`: a press in it has to reach the document, where its own layer clears its mark that the press
   * was inside it, or the next press outside it (on its overlay) is taken for one inside and does not close it.
   */
  events?: readonly ShieldedEvent[];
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
  { host = node, whileLayerOpen = false, events = STOPPED_EVENTS }: ShieldOptions = {}
): () => void {
  // The node is not a layer of its own, whatever it renders: only a layer put in the page counts.
  const active = () =>
    !whileLayerOpen ||
    findTopModalLayer(node.ownerDocument, (layer) => node.contains(layer)) !== null;
  return shield((target) => node.contains(target), host, active, events);
}

/**
 * `shieldFromModalLayer` for content that a component puts on `body` by itself, such as a menu or a popover opened from
 * a node that is shielded: there is no node of its own to hold, so `covers` says which targets are the content's. It acts
 * whether or not a layer is open. `events` is which of the events to stop (default all five; see `ShieldOptions.events`: a
 * press that is stopped never reaches the content's own layer on the document either). Returns the function that takes the
 * shield away.
 */
export function shieldPortaledContent(
  covers: (target: Node) => boolean,
  host: Element = document.body,
  events: readonly ShieldedEvent[] = STOPPED_EVENTS
): () => void {
  return shield(covers, host, () => true, events);
}

function shield(
  inside: (target: Node) => boolean,
  host: Element,
  active: () => boolean,
  events: readonly ShieldedEvent[]
): () => void {
  const stop = (event: Event) => {
    if (event.target instanceof Node && inside(event.target) && active()) {
      event.stopPropagation();
    }
  };
  for (const name of events) {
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
  if (events.includes("focusout")) view?.addEventListener("focusout", onFocusOut, true);
  return () => {
    for (const name of events) host.removeEventListener(name, stop);
    view?.removeEventListener("focusout", onFocusOut, true);
  };
}

type EscapeClaim = {
  close: () => void;
  covers?: (target: EventTarget | null) => boolean;
};

/** The claims on each window, latest last, and the one listener that serves them. */
const escapeViews = new Map<
  Window,
  { claims: EscapeClaim[]; onKey: (event: KeyboardEvent) => void }
>();

function escapeListener(claims: EscapeClaim[]) {
  return (event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.isComposing || event.defaultPrevented) return;
    for (let index = claims.length - 1; index >= 0; index--) {
      const claim = claims[index];
      if (!claim || (claim.covers && !claim.covers(event.target))) continue;
      // A layer asks `defaultPrevented` before it closes on Escape (but runs its own `onEscapeKeyDown` first), so the key
      // stops here: nothing under the claimed one hears it, whichever copy of Radix it is from.
      event.preventDefault();
      event.stopPropagation();
      claim.close();
      return;
    }
  };
}

export interface ClaimEscapeOptions {
  /**
   * Says whether a key pressed on `target` (where focus is: `body` when nothing has it) is the claim's to take. A key
   * from anywhere else goes on as if there were no claim, so what is open above the claimed thing (a menu or popover of the
   * page, put on `body`) closes first, as it would without it. Default: every key.
   */
  covers?: (target: EventTarget | null) => boolean;
  /** The window to listen on. Default `window`. */
  view?: Window;
}

/**
 * Makes `close` the one that Escape calls while it is claimed, for something put above a modal layer that the layer does
 * not know about, such as a popover or a menu of another copy of Radix than the layer's (each copy knows only its own
 * layers, so the layer would take itself for the top one and close). The latest claim that covers the key is the top:
 * Escape calls its `close` and nothing else hears the key, so no layer under it closes and none runs its own
 * `onEscapeKeyDown`. It runs before the layers listen, on the window, and leaves a key that is part of composing text
 * (IME) or that something already took alone. Returns the function that gives the claim up.
 */
export function claimEscape(
  close: () => void,
  { covers, view = window }: ClaimEscapeOptions = {}
): () => void {
  let entry = escapeViews.get(view);
  if (!entry) {
    const claims: EscapeClaim[] = [];
    entry = { claims, onKey: escapeListener(claims) };
    escapeViews.set(view, entry);
    view.addEventListener("keydown", entry.onKey, true);
  }
  const { claims, onKey } = entry;
  const claim: EscapeClaim = { close, covers };
  claims.push(claim);
  return () => {
    const index = claims.lastIndexOf(claim);
    if (index >= 0) claims.splice(index, 1);
    if (claims.length === 0 && escapeViews.get(view) === entry) {
      view.removeEventListener("keydown", onKey, true);
      escapeViews.delete(view);
    }
  };
}
