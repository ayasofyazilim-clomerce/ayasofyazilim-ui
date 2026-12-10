import { act } from "@testing-library/react";

type Listener = (event: MediaQueryListEvent) => void;

type MockMediaList = {
  media: string;
  matches: boolean;
  listeners: Set<Listener>;
};

/** Whether a query of `(min-width: Npx)` and `(max-width: Npx)` parts matches `width`. */
function matchesWidth(query: string, width: number) {
  const min = /min-width:\s*([\d.]+)px/.exec(query);
  const max = /max-width:\s*([\d.]+)px/.exec(query);
  return (
    (!min || width >= Number(min[1])) && (!max || width <= Number(max[1]))
  );
}

function setInnerWidth(width: number) {
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    writable: true,
    value: width,
  });
}

/**
 * Sets `window.innerWidth` and replaces `matchMedia` (jsdom has none) with one
 * that answers `min-width` / `max-width` queries from that width. `setWidth`
 * resizes the window and fires `change` on every list whose answer flips, in
 * `act`. Call `restore` after the test.
 */
export function mockViewport(width: number) {
  const original = {
    matchMedia: window.matchMedia,
    innerWidth: window.innerWidth,
  };
  const lists = new Set<MockMediaList>();
  setInnerWidth(width);

  window.matchMedia = (query: string) => {
    const list: MockMediaList = {
      media: query,
      matches: matchesWidth(query, window.innerWidth),
      listeners: new Set(),
    };
    lists.add(list);
    return {
      get matches() {
        return list.matches;
      },
      media: query,
      onchange: null,
      addEventListener: (_type: string, listener: Listener) =>
        list.listeners.add(listener),
      removeEventListener: (_type: string, listener: Listener) =>
        list.listeners.delete(listener),
      addListener: (listener: Listener) => list.listeners.add(listener),
      removeListener: (listener: Listener) => list.listeners.delete(listener),
      dispatchEvent: () => false,
    } as unknown as MediaQueryList;
  };

  return {
    setWidth(next: number) {
      act(() => {
        setInnerWidth(next);
        lists.forEach((list) => {
          const matches = matchesWidth(list.media, next);
          if (matches === list.matches) return;
          list.matches = matches;
          list.listeners.forEach((listener) =>
            listener({ matches, media: list.media } as MediaQueryListEvent)
          );
        });
      });
    },
    restore() {
      window.matchMedia = original.matchMedia;
      setInnerWidth(original.innerWidth);
    },
  };
}
