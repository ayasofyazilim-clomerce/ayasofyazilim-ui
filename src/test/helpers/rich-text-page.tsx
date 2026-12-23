import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as React from "react";
import {
  RichTextEditor,
  type RichTextEditorProps,
} from "@ayasofyazilim-clomerce/ui/custom/rich-text-editor";

/**
 * Drives `RichTextEditor` the way a person does, through the page only: the
 * DOM selection, keys, clipboard events and the value a form would post. It
 * knows nothing about the engine behind the editor.
 */

/** The engine measures the selection, which jsdom doesn't lay out. */
export function stubLayout() {
  const rect = {
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: 0,
    height: 0,
    toJSON: () => ({}),
  } as DOMRect;
  Range.prototype.getBoundingClientRect = () => rect;
  Range.prototype.getClientRects = () =>
    ({
      length: 0,
      item: () => null,
      [Symbol.iterator]: [][Symbol.iterator],
    }) as unknown as DOMRectList;
  document.elementFromPoint = () => null;
}

/** Lets the engine read what changed in the page: it does so a moment later. */
export const settle = (ms = 30) =>
  act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)));

/**
 * A place in the text: `["word", 2]` is after the second letter of the first
 * piece of text that holds "word", `["h2"]` the start of that (empty) element.
 */
export type Place = [text: string, offset: number] | [selector: string];

function resolve(area: HTMLElement, place: Place): [Node, number] {
  if (place.length === 1) {
    const element = area.querySelector(place[0]);
    if (!element) throw new Error(`No ${place[0]} in ${area.innerHTML}`);
    return [element, 0];
  }
  const [text, offset] = place;
  const walker = document.createTreeWalker(area, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const at = node.textContent?.indexOf(text) ?? -1;
    if (at >= 0) return [node, at + offset];
  }
  throw new Error(`No "${text}" in ${area.innerHTML}`);
}

export async function openEditor(props: Partial<RichTextEditorProps> = {}) {
  const user = userEvent.setup({ delay: null });
  const onChange = jest.fn<void, [string]>();
  const all = { "aria-label": "Text", name: "content", onChange, ...props };
  const view = render(<RichTextEditor {...all} />);
  const area = await screen.findByRole("textbox", { name: "Text" });
  await settle();
  const posted = () =>
    view.container.querySelector<HTMLInputElement>('input[name="content"]')
      ?.value;

  return {
    unmount: view.unmount,
    area,
    onChange,
    /** What the form would post now. */
    html: () => posted(),
    async select(from: Place, to: Place = from) {
      act(() => area.focus());
      const [startNode, start] = resolve(area, from);
      const [endNode, end] = resolve(area, to);
      act(() => {
        document
          .getSelection()
          ?.setBaseAndExtent(startNode, start, endNode, end);
      });
      await settle();
    },
    /** Keys in user-event's syntax: `{Control>}b{/Control}`, `{Enter}`. */
    async press(keys: string) {
      await user.keyboard(keys);
      await settle();
    },
    /** Types a text; the engine reads it after each word and sign. */
    async type(text: string) {
      for (const part of text.match(/[a-z\d]+|[^]/gi) ?? []) {
        await user.keyboard(
          part === "\n" ? "{Enter}" : part.replace(/[[{]/, "$&$&"),
        );
        await settle(5);
      }
      await settle();
    },
    async click(name: string) {
      await user.click(screen.getByRole("button", { name }));
      await settle();
    },
    pressed: (name: string) =>
      screen.getByRole("button", { name }).getAttribute("aria-pressed"),
    enabled: (name: string) =>
      !(screen.getByRole("button", { name }) as HTMLButtonElement).disabled,
    async paste(data: { text?: string; html?: string }) {
      const event = new Event("paste", { bubbles: true, cancelable: true });
      const types: Record<string, string | undefined> = {
        "text/plain": data.text,
        "text/html": data.html,
      };
      Object.assign(event, {
        clipboardData: {
          files: [],
          items: [],
          types: Object.keys(types).filter((type) => types[type]),
          getData: (type: string) => types[type] ?? "",
        },
      });
      act(() => {
        area.dispatchEvent(event);
      });
      await settle();
    },
    /** What a copy puts on the clipboard as plain text. */
    copyText() {
      const event = new Event("copy", { bubbles: true, cancelable: true });
      const data: Record<string, string> = {};
      Object.assign(event, {
        clipboardData: {
          clearData: () => undefined,
          setData: (type: string, value: string) => {
            data[type] = value;
          },
        },
      });
      act(() => {
        area.dispatchEvent(event);
      });
      return data["text/plain"];
    },
    async setProps(next: Partial<RichTextEditorProps>) {
      view.rerender(<RichTextEditor {...all} {...next} />);
      await settle();
    },
  };
}
