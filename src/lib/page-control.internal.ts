/**
 * From a part of a control to the control: what the select tool takes when a person points at the text, the icon or the
 * badge of a tab or a button. A note on the part is often not found again (a `path` has no name, a badge changes its
 * number); a note on a control that has a test id of its own is.
 *
 * `page-picker` shares the helpers here, so this file does not import from it.
 */
import {
  isHiddenElement,
  isInsideValueHolder,
  isPrivate,
  reading,
  roleOf,
} from "@ayasofyazilim-clomerce/ui/lib/accessible-name";
import type { DescribeOptions } from "@ayasofyazilim-clomerce/ui/lib/page-anchors";
import {
  DEFAULT_TEST_ID,
  testIdHolders,
  usableTestId,
} from "./page-identifiers.internal";

/** What a keyboard user steps through with Tab, and a few more that carry a role (a summary, a media control). */
export const FOCUSABLE_SELECTOR = [
  "a[href]",
  "area[href]",
  "button",
  "input:not([type='hidden'])",
  "select",
  "textarea",
  "summary",
  "[tabindex]",
  "[contenteditable]:not([contenteditable='false'])",
  "audio[controls]",
  "video[controls]",
].join(",");

/** The element's parent in the composed tree (a shadow root's parent is its host). */
export function composedParentElement(element: Element): Element | null {
  const parent = element.parentNode;
  if (!parent) return null;
  if (parent.nodeType === 11 && "host" in parent) {
    return (parent as ShadowRoot).host;
  }
  return parent.nodeType === 1 ? (parent as Element) : null;
}

export function hasBox(element: Element): boolean {
  const rect = element.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

/**
 * The roles of what a person operates as one thing. Not `link`, which may wrap a whole card or row, and not `combobox`,
 * which is a field: what is inside it is not described.
 */
const CONTROL_ROLES = new Set([
  "tab",
  "button",
  "option",
  "switch",
  "checkbox",
  "radio",
  "menuitem",
  "menuitemcheckbox",
  "menuitemradio",
]);

/** What makes a control a container: its parts mean something by themselves. */
const STRUCTURE_SELECTOR = [
  "h1,h2,h3,h4,h5,h6,ul,ol,table,menu",
  ...["heading", "list", "table", "menu", "grid", "treegrid"].map(
    (role) => `[role="${role}"]`
  ),
].join(",");

/**
 * Whether `describeElement` gives this control a test id of its own that is on nothing else, so that `findAnchor` finds
 * it again, and the control is one thing to a person. The page is searched last, as that costs most.
 */
function isWholeControl(
  control: Element,
  testId: string,
  attributeName: string,
  skip: DescribeOptions["skip"]
): boolean {
  if (control.querySelectorAll(FOCUSABLE_SELECTOR).length > 1) return false;
  if (control.querySelector(STRUCTURE_SELECTOR)) return false;
  if (isPrivate(control) || isInsideValueHolder(control)) return false;
  if (isHiddenElement(control, { aria: false }) || !hasBox(control)) return false;
  if (!usableTestId(testId)) return false;
  const holders = testIdHolders(
    control.ownerDocument,
    attributeName,
    testId,
    skip
  );
  return holders.length === 1 && holders[0] === control;
}

/**
 * The tab, button, option, switch, checkbox, radio or menu item that `element` is a part of, when it has a test id of
 * its own that tells it apart; else `element`. Something inside it that a person operates by itself (a Close button in a
 * tab, a link in a `role="button"`) stays what it is. The link inside a tab, an option or a menu item does that
 * control's own work, so it is a part.
 */
export function wholeControlOf(
  element: Element,
  options: Pick<DescribeOptions, "testIdAttribute" | "skip"> = {}
): Element {
  const attributeName = options.testIdAttribute ?? DEFAULT_TEST_ID;
  return reading(() => {
    let throughLink = false;
    let current: Element | null = element;
    while (current) {
      const testId = current.getAttribute(attributeName);
      const role = roleOf(current);
      const isControl = role !== null && CONTROL_ROLES.has(role);
      if (testId) {
        const whole =
          current !== element &&
          isControl &&
          !(throughLink && role === "button") &&
          isWholeControl(current, testId, attributeName, options.skip);
        return whole ? current : element;
      }
      if (role === "link") throughLink = true;
      else if (isControl || current.matches(FOCUSABLE_SELECTOR)) return element;
      const parent = composedParentElement(current);
      // `childPick` goes into a host's shadow tree and not to what is slotted into it: Child could not come back here.
      if (parent?.shadowRoot && current.parentNode === parent) return element;
      current = parent;
    }
    return element;
  });
}
