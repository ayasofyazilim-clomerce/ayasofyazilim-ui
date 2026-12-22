import {
  claimEscape,
  FOCUS_EVENTS,
  shieldFromModalLayer,
  shieldPortaledContent,
} from "@ayasofyazilim-clomerce/ui/lib/modal-layer";

/**
 * `claimEscape` and `shieldPortaledContent` are for what a component puts above a modal layer by itself. They are tested
 * on the DOM alone: the Escape or the press is dispatched, and a listener on the document stands for a layer (a layer
 * listens there). The panel of the feedback launcher uses both with real layers, in `feedback-launcher-modal-layer-panel`.
 */

const releases: Array<() => void> = [];
function hold(release: () => void) {
  releases.push(release);
  return release;
}
afterEach(() => {
  while (releases.length > 0) releases.pop()?.();
  document.body.innerHTML = "";
});

function pressEscape(target: Element | Document | Window = document.body, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent("keydown", {
    key: "Escape",
    bubbles: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}

/** What a layer does: it hears the key on the document, in the capture phase. */
function layerHearing(type: string, capture = true) {
  const heard = jest.fn();
  document.addEventListener(type, heard, capture);
  hold(() => document.removeEventListener(type, heard, capture));
  return heard;
}

describe("claimEscape", () => {
  it("calls the claim's close on Escape, and on no other key", () => {
    const close = jest.fn();
    hold(claimEscape(close));
    pressEscape(document.body, { key: "a" });
    expect(close).not.toHaveBeenCalled();
    pressEscape();
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("takes the key: it is marked as handled and nothing after the window hears it, a layer included", () => {
    const layer = layerHearing("keydown");
    const close = jest.fn();
    hold(claimEscape(close));
    const event = pressEscape();
    expect(close).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(true);
    expect(layer).not.toHaveBeenCalled();
  });

  it("leaves the key alone when nothing is claimed", () => {
    const layer = layerHearing("keydown");
    const event = pressEscape();
    expect(layer).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(false);
  });

  it("gives the key to the latest claim only", () => {
    const first = jest.fn();
    const second = jest.fn();
    hold(claimEscape(first));
    hold(claimEscape(second));
    pressEscape();
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
  });

  it("gives the key back to the claim under it when the latest is released", () => {
    const first = jest.fn();
    const second = jest.fn();
    hold(claimEscape(first));
    const releaseSecond = claimEscape(second);
    releaseSecond();
    pressEscape();
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();
  });

  it("keeps the later claim when the earlier one is released first", () => {
    const first = jest.fn();
    const second = jest.fn();
    const releaseFirst = claimEscape(first);
    hold(claimEscape(second));
    releaseFirst();
    pressEscape();
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
  });

  it("releasing a claim twice does not touch the others", () => {
    const first = jest.fn();
    const second = jest.fn();
    hold(claimEscape(first));
    const releaseSecond = claimEscape(second);
    releaseSecond();
    releaseSecond();
    pressEscape();
    expect(first).toHaveBeenCalledTimes(1);
  });

  it("listens once for any number of claims, and stops listening with the last", () => {
    const add = jest.spyOn(window, "addEventListener");
    const remove = jest.spyOn(window, "removeEventListener");
    const keydownAdds = () => add.mock.calls.filter(([type]) => type === "keydown").length;
    const keydownRemoves = () => remove.mock.calls.filter(([type]) => type === "keydown").length;
    const releaseOne = claimEscape(jest.fn());
    const releaseTwo = claimEscape(jest.fn());
    expect(keydownAdds()).toBe(1);
    releaseOne();
    expect(keydownRemoves()).toBe(0);
    releaseTwo();
    expect(keydownRemoves()).toBe(1);
    const [, listener, capture] = remove.mock.calls.find(([type]) => type === "keydown") ?? [];
    expect(capture).toBe(true);
    expect(add.mock.calls.find(([type]) => type === "keydown")?.[1]).toBe(listener);
    // Nothing is claimed any more: the key goes on to the layer.
    const layer = layerHearing("keydown");
    expect(pressEscape().defaultPrevented).toBe(false);
    expect(layer).toHaveBeenCalledTimes(1);
    add.mockRestore();
    remove.mockRestore();
  });

  it("starts listening again for a claim made after the last was released", () => {
    claimEscape(jest.fn())();
    const close = jest.fn();
    hold(claimEscape(close));
    pressEscape();
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("leaves a key that is part of composing text", () => {
    const close = jest.fn();
    hold(claimEscape(close));
    const event = pressEscape(document.body, { isComposing: true });
    expect(close).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });

  it("leaves a key that something already took", () => {
    const close = jest.fn();
    // A listener on the window that ran first (it was added before the claim) took the key.
    const took = (event: Event) => event.preventDefault();
    window.addEventListener("keydown", took, true);
    hold(() => window.removeEventListener("keydown", took, true));
    hold(claimEscape(close));
    pressEscape();
    expect(close).not.toHaveBeenCalled();
  });

  describe("with `covers`", () => {
    it("takes only a key that comes from where it covers", () => {
      const inside = document.body.appendChild(document.createElement("div"));
      const outside = document.body.appendChild(document.createElement("div"));
      const layer = layerHearing("keydown");
      const close = jest.fn();
      hold(claimEscape(close, { covers: (target) => target instanceof Node && inside.contains(target) }));
      expect(pressEscape(outside).defaultPrevented).toBe(false);
      expect(close).not.toHaveBeenCalled();
      expect(layer).toHaveBeenCalledTimes(1);
      expect(pressEscape(inside).defaultPrevented).toBe(true);
      expect(close).toHaveBeenCalledTimes(1);
      expect(layer).toHaveBeenCalledTimes(1);
    });

    it("hands a key it does not cover to the claim under it", () => {
      const first = jest.fn();
      const second = jest.fn();
      hold(claimEscape(first));
      hold(claimEscape(second, { covers: () => false }));
      pressEscape();
      expect(first).toHaveBeenCalledTimes(1);
      expect(second).not.toHaveBeenCalled();
    });

    it("is asked with the target the key is aimed at", () => {
      const target = document.body.appendChild(document.createElement("button"));
      const covers = jest.fn().mockReturnValue(true);
      hold(claimEscape(jest.fn(), { covers }));
      pressEscape(target);
      expect(covers).toHaveBeenCalledWith(target);
    });
  });

  describe("on more than one window", () => {
    it("serves the claims of each window with a listener of its own", () => {
      const frame = document.body.appendChild(document.createElement("iframe"));
      const view = frame.contentWindow as Window;
      const FrameKeyboardEvent = (view as unknown as typeof globalThis).KeyboardEvent;
      const here = jest.fn();
      const there = jest.fn();
      const releaseHere = claimEscape(here);
      hold(claimEscape(there, { view }));
      const frameBody = view.document.body;
      frameBody.dispatchEvent(
        new FrameKeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })
      );
      expect(there).toHaveBeenCalledTimes(1);
      expect(here).not.toHaveBeenCalled();
      pressEscape();
      expect(here).toHaveBeenCalledTimes(1);
      // Giving up the claim here does not take the one in the frame away.
      releaseHere();
      frameBody.dispatchEvent(
        new FrameKeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })
      );
      expect(there).toHaveBeenCalledTimes(2);
    });
  });
});

describe("shieldPortaledContent", () => {
  function setup() {
    const menu = document.body.appendChild(document.createElement("div"));
    const button = menu.appendChild(document.createElement("button"));
    const page = document.body.appendChild(document.createElement("div"));
    const other = page.appendChild(document.createElement("button"));
    const covers = (target: Node) => menu.contains(target);
    return { menu, button, other, covers };
  }
  const EVENTS = ["pointerdown", "focusin", "focusout", "wheel", "touchmove"] as const;
  const fire = (target: Element, type: string) =>
    target.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }));

  it.each(EVENTS)("keeps a %s on the content it covers from the document", (type) => {
    const { button, covers } = setup();
    const heard = layerHearing(type, false);
    hold(shieldPortaledContent(covers));
    fire(button, type);
    expect(heard).not.toHaveBeenCalled();
  });

  it.each(EVENTS)("lets a %s elsewhere through", (type) => {
    const { other, covers } = setup();
    const heard = layerHearing(type, false);
    hold(shieldPortaledContent(covers));
    fire(other, type);
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it("acts with no layer open: it does not wait for one", () => {
    const { button, covers } = setup();
    const heard = layerHearing("pointerdown", false);
    hold(shieldPortaledContent(covers));
    expect(document.querySelector("[aria-modal='true'], dialog[open]")).toBeNull();
    fire(button, "pointerdown");
    expect(heard).not.toHaveBeenCalled();
  });

  it("leaves the covered content's own handlers alone: they run before the event stops", () => {
    const { button, covers } = setup();
    const own = jest.fn();
    button.addEventListener("pointerdown", own);
    hold(shieldPortaledContent(covers));
    fire(button, "pointerdown");
    expect(own).toHaveBeenCalledTimes(1);
  });

  it("keeps a focus that moves from outside into the content from the handlers of what it leaves", () => {
    const { button, other, covers } = setup();
    const leaving = jest.fn();
    other.addEventListener("focusout", leaving);
    hold(shieldPortaledContent(covers));
    other.dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: button }));
    expect(leaving).not.toHaveBeenCalled();
    // Focus that moves out of the content reaches the content's own handlers as usual.
    const own = jest.fn();
    button.addEventListener("focusout", own);
    button.dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: other }));
    expect(own).toHaveBeenCalledTimes(1);
  });

  it("stops only the events it is given, so a press can reach the document", () => {
    const { button, covers } = setup();
    const press = layerHearing("pointerdown", false);
    const focus = layerHearing("focusin", false);
    hold(shieldPortaledContent(covers, document.body, ["focusin", "focusout"]));
    fire(button, "pointerdown");
    fire(button, "focusin");
    expect(press).toHaveBeenCalledTimes(1);
    expect(focus).not.toHaveBeenCalled();
  });

  it("takes the shield away when it is released", () => {
    const { button, covers } = setup();
    const heard = layerHearing("pointerdown", false);
    const release = shieldPortaledContent(covers);
    release();
    fire(button, "pointerdown");
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it("stops on the host it is given", () => {
    const { button, covers } = setup();
    const host = document.body;
    const atHost = jest.fn();
    const atDocument = layerHearing("pointerdown", false);
    host.addEventListener("pointerdown", atHost);
    hold(() => host.removeEventListener("pointerdown", atHost));
    hold(shieldPortaledContent(covers, host));
    fire(button, "pointerdown");
    expect(atHost).toHaveBeenCalledTimes(1);
    expect(atDocument).not.toHaveBeenCalled();
  });
});

describe("shieldFromModalLayer with `events`", () => {
  it("a node that is a layer itself keeps only its focus from the layer under it, and its presses reach the document", () => {
    const node = document.body.appendChild(document.createElement("div"));
    const button = node.appendChild(document.createElement("button"));
    const press = layerHearing("pointerdown", false);
    const focus = layerHearing("focusin", false);
    hold(shieldFromModalLayer(node, { host: document.body, events: FOCUS_EVENTS }));
    button.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    button.dispatchEvent(new Event("focusin", { bubbles: true }));
    expect(press).toHaveBeenCalledTimes(1);
    expect(focus).not.toHaveBeenCalled();
  });

  it("stops all five by default", () => {
    const node = document.body.appendChild(document.createElement("div"));
    const button = node.appendChild(document.createElement("button"));
    const press = layerHearing("pointerdown", false);
    hold(shieldFromModalLayer(node, { host: document.body }));
    button.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(press).not.toHaveBeenCalled();
  });

  it("takes away what it added, the window's focusout listener included", () => {
    const node = document.body.appendChild(document.createElement("div"));
    const add = jest.spyOn(window, "addEventListener");
    const remove = jest.spyOn(window, "removeEventListener");
    const release = shieldFromModalLayer(node, { host: document.body, events: FOCUS_EVENTS });
    const added = add.mock.calls.filter(([type]) => type === "focusout").length;
    release();
    const removed = remove.mock.calls.filter(([type]) => type === "focusout").length;
    expect(added).toBe(1);
    expect(removed).toBe(1);
    add.mockRestore();
    remove.mockRestore();
  });
});
