import {
  baseKeymap,
  chainCommands,
  createParagraphNear,
  exitCode,
  joinTextblockBackward,
  joinTextblockForward,
  lift,
  liftEmptyBlock,
  newlineInCode,
  setBlockType,
  splitBlockKeepMarks,
  toggleMark,
  wrapIn,
} from "prosemirror-commands";
import {
  closeHistory,
  history,
  redo,
  redoDepth,
  undo,
  undoDepth,
} from "prosemirror-history";
import {
  InputRule,
  inputRules,
  textblockTypeInputRule,
  undoInputRule,
  wrappingInputRule,
} from "prosemirror-inputrules";
import { keymap } from "prosemirror-keymap";
import {
  DOMParser,
  DOMSerializer,
  Fragment,
  Schema,
  Slice,
  type MarkType,
  type Node,
  type NodeType,
} from "prosemirror-model";
import {
  liftListItem,
  sinkListItem,
  splitListItemKeepMarks,
  wrapInList,
} from "prosemirror-schema-list";
import {
  EditorState,
  NodeSelection,
  Plugin,
  Selection,
  TextSelection,
  type Command,
  type Transaction,
} from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

/**
 * `RichTextEditor`'s engine on ProseMirror: which HTML it knows, its keys,
 * what typing and pasting do, and the toolbar's commands. No React here.
 */

/** The only links the editor keeps, wherever they come from. */
export const ALLOWED_LINK = /^(https?:\/\/|mailto:)/i;

// The marks' order is the order of their tags in the HTML.
const schema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: {
      group: "block",
      content: "inline*",
      parseDOM: [{ tag: "p" }],
      toDOM: () => ["p", 0],
    },
    heading: {
      group: "block",
      content: "inline*",
      defining: true,
      attrs: { level: { default: 2 } },
      parseDOM: [2, 3].map((level) => ({ tag: `h${level}`, attrs: { level } })),
      toDOM: (node) => [`h${node.attrs.level}`, 0],
    },
    blockquote: {
      group: "block",
      content: "block+",
      defining: true,
      parseDOM: [{ tag: "blockquote" }],
      toDOM: () => ["blockquote", 0],
    },
    bulletList: {
      group: "block list",
      content: "listItem+",
      parseDOM: [{ tag: "ul" }],
      toDOM: () => ["ul", 0],
    },
    orderedList: {
      group: "block list",
      content: "listItem+",
      attrs: { start: { default: 1 }, type: { default: null } },
      parseDOM: [
        {
          tag: "ol",
          getAttrs: (list) => ({
            start: list.hasAttribute("start")
              ? parseInt(list.getAttribute("start") ?? "", 10)
              : 1,
            type: listTypeOf(list),
          }),
        },
      ],
      toDOM: ({ attrs: { start, type } }) => [
        "ol",
        { start: start === 1 ? null : start, type },
        0,
      ],
    },
    listItem: {
      content: "paragraph block*",
      defining: true,
      parseDOM: [{ tag: "li" }],
      toDOM: () => ["li", 0],
    },
    codeBlock: {
      group: "block",
      content: "text*",
      marks: "",
      code: true,
      defining: true,
      attrs: { language: { default: null } },
      parseDOM: [
        {
          tag: "pre",
          preserveWhitespace: "full",
          getAttrs: (pre) => ({
            language:
              /(?:^|\s)language-(\S+)/.exec(
                pre.firstElementChild?.className ?? "",
              )?.[1] ?? null,
          }),
        },
      ],
      toDOM: ({ attrs: { language } }) => [
        "pre",
        ["code", { class: language ? `language-${language}` : null }, 0],
      ],
    },
    horizontalRule: {
      group: "block",
      parseDOM: [{ tag: "hr" }],
      toDOM: () => ["hr"],
    },
    text: { group: "inline" },
    hardBreak: {
      group: "inline",
      inline: true,
      selectable: false,
      linebreakReplacement: true,
      parseDOM: [{ tag: "br" }],
      toDOM: () => ["br"],
    },
  },
  marks: {
    link: {
      attrs: {
        href: {},
        target: { default: "_blank" },
        rel: { default: "noopener noreferrer" },
        class: { default: null },
        title: { default: null },
      },
      parseDOM: [
        {
          tag: "a[href]",
          getAttrs: (link) => {
            const href = link.getAttribute("href") ?? "";
            return (
              ALLOWED_LINK.test(href) && {
                href,
                target: link.getAttribute("target") ?? "_blank",
                rel: link.getAttribute("rel") ?? "noopener noreferrer",
                class: link.getAttribute("class"),
                title: link.getAttribute("title"),
              }
            );
          },
        },
      ],
      toDOM: ({ attrs: { target, rel, class: className, href, title } }) => [
        "a",
        { target, rel, class: className, href, title },
        0,
      ],
    },
    bold: {
      parseDOM: [
        { tag: "strong" },
        // Google Docs wraps all it copies in <b style="font-weight:normal">.
        { tag: "b", getAttrs: (b) => b.style.fontWeight !== "normal" && null },
        {
          style: "font-weight=400",
          clearMark: (mark) => mark.type.name === "bold",
        },
        {
          style: "font-weight",
          getAttrs: (weight) =>
            /^(bold(er)?|[5-9]\d{2,})$/.test(weight) && null,
        },
      ],
      toDOM: () => ["strong", 0],
    },
    code: {
      code: true,
      excludes: "_",
      parseDOM: [{ tag: "code" }],
      toDOM: () => ["code", 0],
    },
    italic: {
      parseDOM: [
        { tag: "em" },
        { tag: "i", getAttrs: (i) => i.style.fontStyle !== "normal" && null },
        {
          style: "font-style=normal",
          clearMark: (mark) => mark.type.name === "italic",
        },
        { style: "font-style=italic" },
      ],
      toDOM: () => ["em", 0],
    },
    strike: {
      parseDOM: [
        { tag: "s" },
        { tag: "del" },
        { tag: "strike" },
        {
          style: "text-decoration",
          consuming: false,
          getAttrs: (line) => line.includes("line-through") && null,
        },
      ],
      toDOM: () => ["s", 0],
    },
    underline: {
      parseDOM: [
        { tag: "u" },
        {
          style: "text-decoration",
          consuming: false,
          getAttrs: (line) => line.includes("underline") && null,
        },
      ],
      toDOM: () => ["u", 0],
    },
  },
});

const { nodes, marks } = schema;

/** The `type` of an `<ol>`, also when its style says it. "1" is the default. */
function listTypeOf(list: HTMLElement) {
  const style =
    list.style.listStyleType ||
    list.querySelector<HTMLElement>(":scope > li")?.style.listStyleType;
  const type =
    list.getAttribute("type") ??
    {
      "lower-roman": "i",
      "upper-roman": "I",
      "lower-alpha": "a",
      "lower-latin": "a",
      "upper-alpha": "A",
      "upper-latin": "A",
    }[style ?? ""];
  return type && type !== "1" ? type : null;
}

/** Whether there is nothing to see: only empty blocks. */
function isBlank(doc: Node) {
  let blank = true;
  doc.descendants((node) => {
    if (node.isLeaf) blank = false;
    return blank;
  });
  return blank;
}

/** The text as HTML, or "" when there is none. */
export function htmlOf(doc: Node) {
  if (isBlank(doc)) return "";
  const page = document.createElement("div");
  DOMSerializer.fromSchema(schema).serializeFragment(
    doc.content,
    undefined,
    page,
  );
  return page.innerHTML;
}

/** With an empty paragraph after a last heading, list or rule, to type in. */
function withLastParagraph(doc: Node) {
  return doc.lastChild?.type === nodes.paragraph
    ? doc
    : doc.copy(doc.content.addToEnd(nodes.paragraph.create()));
}

/** Reads HTML: the text to edit, and the HTML of what was kept of it. */
export function readHtml(html: string) {
  const page = new window.DOMParser().parseFromString(
    `<body>${html}</body>`,
    "text/html",
  );
  const doc = DOMParser.fromSchema(schema).parse(page.body);
  return { doc: withLastParagraph(doc), html: htmlOf(doc) };
}

/* Commands */

/** Runs the commands one after the other, as one step to undo. */
function chain(...commands: Command[]): Command {
  return (state, dispatch) => {
    const { tr } = state;
    let { doc, selection, storedMarks } = state;
    let done = false;
    for (const command of commands) {
      const now = EditorState.create({ doc, selection, storedMarks });
      const ran = command(now, (part) => {
        part.steps.forEach((step) => tr.step(step));
        ({ doc, selection, storedMarks } = now.apply(part));
      });
      done ||= ran;
    }
    if (done) {
      tr.setSelection(selection.getBookmark().resolve(tr.doc));
      dispatch?.(tr.setStoredMarks(storedMarks).scrollIntoView());
    }
    return done;
  };
}

/** Whether the whole selection is in blocks of this type. */
function isBlockOn({ doc, selection }: EditorState, type: NodeType, level = 0) {
  const { from, to } = selection;
  let covered = -1;
  doc.nodesBetween(from, to, (node, pos) => {
    if (node.type !== type || (level && node.attrs.level !== level)) return;
    covered = Math.max(covered, 0);
    covered += Math.min(to, pos + node.nodeSize) - Math.max(from, pos);
  });
  return covered >= to - from;
}

/** Whether all the selected text has the mark, its spaces too. */
function isMarkOn({ doc, selection, storedMarks }: EditorState, type: MarkType) {
  const { from, to, empty, $from } = selection;
  if (empty) return !!type.isInSet(storedMarks ?? $from.marks());
  let on = false;
  let off = false;
  doc.nodesBetween(from, to, (node, _pos, parent) => {
    // Code can't have it, so code doesn't count.
    if (!node.isText || !parent?.type.allowsMarkType(type)) return;
    if (type.isInSet(node.marks)) on = true;
    else if (!node.marks.some((mark) => mark.type.excludes(type))) off = true;
  });
  return on && !off;
}

/** Turns a mark on or off. `toggleMark` ignores spaces, so not on a selection. */
const toggle =
  (type: MarkType): Command =>
  (state, dispatch, view) => {
    const { from, to, empty } = state.selection;
    if (empty) return toggleMark(type)(state, dispatch, view);
    const { tr } = state;
    if (isMarkOn(state, type)) tr.removeMark(from, to, type);
    else tr.addMark(from, to, type.create());
    dispatch?.(tr.scrollIntoView());
    return true;
  };

/** Takes the selected blocks out of their lists and quotes, as paragraphs. */
const clearBlocks: Command = ({ selection, tr }, dispatch) => {
  let before: Node;
  do {
    before = tr.doc;
    const { mapping } = tr;
    const done = mapping.maps.length;
    // Outer blocks first: what is around a block goes before the block can.
    before.nodesBetween(
      mapping.map(selection.from),
      mapping.map(selection.to),
      (_node, pos) => {
        const at = tr.mapping.slice(done).map(pos);
        if (!tr.doc.nodeAt(at)?.isBlock) return;
        const block = NodeSelection.create(tr.doc, at);
        lift(EditorState.create({ doc: tr.doc, selection: block }), (part) =>
          part.steps.forEach((step) => tr.step(step)),
        );
      },
    );
  } while (!tr.doc.eq(before));
  const { mapping } = tr;
  tr.setBlockType(
    mapping.map(selection.from),
    mapping.map(selection.to),
    nodes.paragraph,
  );
  dispatch?.(tr);
  return tr.docChanged;
};

/** Makes the selected blocks this type, out of a list when they can't be in it. */
const setBlock =
  (type: NodeType, attrs?: { level: number }): Command =>
  (state, dispatch) => {
    const set = setBlockType(type, attrs);
    return (set(state) ? chain(set) : chain(clearBlocks, set))(state, dispatch);
  };

const toggleBlock =
  (type: NodeType, level?: number): Command =>
  (state, dispatch) =>
    isBlockOn(state, type, level)
      ? setBlock(nodes.paragraph)(state, dispatch)
      : setBlock(type, level ? { level } : undefined)(state, dispatch);

/** The closest list around the selection's start. */
function listAround({ selection: { $from } }: EditorState) {
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth);
    if (node.type.isInGroup("list")) {
      return { node, depth, pos: $from.before(depth) };
    }
  }
  return undefined;
}

/** Joins the list around the cursor with the same kind of list next to it. */
const joinLists: Command = (state, dispatch) => {
  const list = listAround(state);
  if (!list) return false;
  const { tr } = state;
  const joins = (other: Node | null | undefined) =>
    other?.type === list.node.type && other.attrs.type === list.node.attrs.type;
  const end = list.pos + list.node.nodeSize;
  if (joins(tr.doc.resolve(end).nodeAfter)) tr.join(end);
  if (joins(tr.doc.resolve(list.pos).nodeBefore)) tr.join(list.pos);
  dispatch?.(tr);
  return tr.docChanged;
};

const toggleList =
  (type: NodeType): Command =>
  (state, dispatch) => {
    const { $from, $to } = state.selection;
    const range = $from.blockRange($to);
    const list = listAround(state);
    if (list && range && range.depth > 0 && range.depth - list.depth <= 1) {
      if (list.node.type === type) {
        return liftListItem(nodes.listItem)(state, dispatch);
      }
      return chain((now, send) => {
        send?.(now.tr.setNodeMarkup(list.pos, type));
        return true;
      }, joinLists)(state, dispatch);
    }
    const wrap = wrapInList(type);
    return (
      wrap(state)
        ? chain(wrap, joinLists)
        : chain(clearBlocks, wrap, joinLists)
    )(state, dispatch);
  };

const toggleQuote: Command = (state, dispatch) =>
  isBlockOn(state, nodes.blockquote)
    ? lift(state, dispatch)
    : wrapIn(nodes.blockquote)(state, dispatch);

/** The link around the selection's start, from end to end. */
function linkAround({ selection: { $from } }: EditorState) {
  const { parent, parentOffset } = $from;
  const mark = [
    parent.childAfter(parentOffset),
    parent.childBefore(parentOffset),
  ]
    .map(({ node }) => node && marks.link.isInSet(node.marks))
    .find(Boolean);
  if (!mark) return undefined;
  let found: { from: number; to: number } | undefined;
  parent.forEach((node, offset) => {
    const from = $from.start() + offset;
    const to = from + node.nodeSize;
    if (!mark.isInSet(node.marks)) return;
    if (found?.to === from) found.to = to;
    else if (!found || found.to < $from.pos) found = { from, to };
  });
  return found;
}

/** Selects all of the link the selection starts in, then changes its text. */
const onLink =
  (change: (tr: Transaction, from: number, to: number) => void): Command =>
  (state, dispatch) => {
    const { tr, selection } = state;
    const link = linkAround(state);
    if (link && link.to >= selection.to) {
      tr.setSelection(TextSelection.create(tr.doc, link.from, link.to));
    }
    change(tr, tr.selection.from, tr.selection.to);
    dispatch?.(tr.scrollIntoView());
    return true;
  };

export const setLink = (href: string) =>
  onLink((tr, from, to) =>
    tr.doc.nodesBetween(from, to, (node, pos) => {
      if (!node.isInline) return;
      // A link that is there keeps the rest of what it has.
      const attrs = marks.link.isInSet(node.marks)?.attrs;
      tr.addMark(
        Math.max(from, pos),
        Math.min(to, pos + node.nodeSize),
        marks.link.create({ ...attrs, href }),
      );
    }),
  );

export const commands = {
  bold: toggle(marks.bold),
  italic: toggle(marks.italic),
  underline: toggle(marks.underline),
  strike: toggle(marks.strike),
  heading2: toggleBlock(nodes.heading, 2),
  heading3: toggleBlock(nodes.heading, 3),
  bulletList: toggleList(nodes.bulletList),
  orderedList: toggleList(nodes.orderedList),
  quote: toggleQuote,
  removeLink: onLink((tr, from, to) =>
    tr.removeMark(from, to, marks.link).removeStoredMark(marks.link),
  ),
  undo,
  redo,
} satisfies Record<string, Command>;

/** What the toolbar shows. */
export function toolbarState(state: EditorState) {
  const { doc, selection } = state;
  let href: string | undefined;
  const readLink = (node: Node) => {
    href ??= marks.link.isInSet(node.marks)?.attrs.href;
  };
  if (selection.empty) {
    href = marks.link.isInSet(selection.$from.marks())?.attrs.href;
  } else doc.nodesBetween(selection.from, selection.to, readLink);
  return {
    bold: isMarkOn(state, marks.bold),
    italic: isMarkOn(state, marks.italic),
    underline: isMarkOn(state, marks.underline),
    strike: isMarkOn(state, marks.strike),
    heading2: isBlockOn(state, nodes.heading, 2),
    heading3: isBlockOn(state, nodes.heading, 3),
    bulletList: isBlockOn(state, nodes.bulletList),
    orderedList: isBlockOn(state, nodes.orderedList),
    quote: isBlockOn(state, nodes.blockquote),
    link: isMarkOn(state, marks.link),
    /** The address of the first link in the selection. */
    href,
    empty: selection.empty,
    canUndo: undoDepth(state) > 0,
    canRedo: redoDepth(state) > 0,
  };
}

/* Links in typed and pasted text */

/** The web and email addresses in a text, without the punctuation after them. */
function addressesIn(text: string) {
  return [...text.matchAll(/\b(?:https?:\/\/|mailto:)[^\s<>"“”]+/gi)].flatMap(
    ({ 0: found, index }) => {
      const count = (sign: string) => found.split(sign).length;
      // Closing brackets that no bracket in the address opens.
      let round = count(")") - count("(");
      let square = count("]") - count("[");
      let end = found.length;
      for (; ; end--) {
        const last = found.charAt(end - 1);
        if (last === ")" && round > 0) round--;
        else if (last === "]" && square > 0) square--;
        else if (!/[.,!?:;'’…]/.test(last)) break;
      }
      const address = found.slice(0, end);
      return /^(https?:\/\/[^/?#]|mailto:[^@]+@.)/i.test(address)
        ? [{ address, index }]
        : [];
    },
  );
}

/** Links the word that ends at `end` when all of it is an address. */
function linkWord(tr: Transaction, end: number) {
  const $end = tr.doc.resolve(end);
  if (!$end.parent.isTextblock || $end.parent.type.spec.code) return false;
  const before = $end.parent.textBetween(0, $end.parentOffset, "", " ");
  const word = before.split(/\s/).pop() ?? "";
  const inside = /^(?:\(.+\)|\[.+\]|“.+”)$/.test(word) ? word.slice(1, -1) : word;
  if (addressesIn(inside)[0]?.address !== inside) return false;
  const from = end - word.length + (inside === word ? 0 : 1);
  const to = from + inside.length;
  if (
    tr.doc.rangeHasMark(from, to, marks.link) ||
    tr.doc.rangeHasMark(from, to, marks.code)
  ) {
    return false;
  }
  tr.addMark(from, to, marks.link.create({ href: inside }));
  return true;
}

const linkWordBefore: Command = ({ tr, selection }, dispatch) => {
  if (!selection.empty || !linkWord(tr, selection.from)) return false;
  dispatch?.(tr);
  return true;
};

function withLinks(content: Fragment): Fragment {
  return Fragment.from(
    content.content.flatMap((node) => {
      if (!node.isText) {
        return node.type.spec.code ? node : node.copy(withLinks(node.content));
      }
      const { text = "" } = node;
      const { link, code } = marks;
      if (link.isInSet(node.marks) || code.isInSet(node.marks)) return node;
      let end = 0;
      const parts = addressesIn(text).flatMap(({ address, index }) => {
        const before = index > end ? [node.cut(end, index)] : [];
        end = index + address.length;
        const linked = link.create({ href: address }).addToSet(node.marks);
        return [...before, node.cut(index, end).mark(linked)];
      });
      return end < text.length ? [...parts, node.cut(end)] : parts;
    }),
  );
}

/** A website's name without https://, not a file's or a person's. */
const BARE_ADDRESS =
  /^(?![^/]+\.(?:js|ts|md|py|sh|cs)$)([\p{L}\d-]+\.)+(\p{L}{2}|com|org|net|edu|gov|info|biz|app|dev|online|site|shop|store|cloud|tech)(:\d+)?([/?#]\S*)?$/iu;

/** A pasted text that is an address from start to end, ready to link. */
function wholeAddress(text: string) {
  if (/^[^\s@:/]+@[^\s@/]+\.\p{L}{2,}$/iu.test(text)) return `mailto:${text}`;
  const address = BARE_ADDRESS.test(text) ? `https://${text}` : text;
  return addressesIn(address)[0]?.address === address ? address : undefined;
}

/* Typing rules */

/** `**bold**` and the like, after a space or at the start of the block. */
const markRule = (match: RegExp, type: MarkType) =>
  new InputRule(
    match,
    (state, [all, marked = "", text = ""], start, end) => {
      const from = start + all.length - marked.length;
      const textFrom = from + marked.indexOf(text);
      return state.tr
        .delete(textFrom + text.length, end)
        .delete(from, textFrom)
        .addMark(from, from + text.length, type.create())
        .removeStoredMark(type);
    },
    { inCodeMark: false },
  );

const languageOf = (match: RegExpMatchArray) => ({
  language: match[1] ?? null,
});

/** Rules for the start of a block. In inline code they are only text. */
const blockRules = [
  textblockTypeInputRule(/^(#{2,3})\s$/, nodes.heading, (match) => ({
    level: match[1]?.length,
  })),
  textblockTypeInputRule(
    /^(?:```|~~~)([a-z]+)?\s$/,
    nodes.codeBlock,
    languageOf,
  ),
  wrappingInputRule(/^\s*>\s$/, nodes.blockquote),
  wrappingInputRule(/^\s*[-+*]\s$/, nodes.bulletList),
  wrappingInputRule(
    /^(\d+)\.\s$/,
    nodes.orderedList,
    (match) => ({ start: Number(match[1]) }),
    (match, { attrs, childCount }) =>
      !attrs.type && attrs.start + childCount === Number(match[1]),
  ),
  new InputRule(
    /^(?:---|—-|___\s|\*\*\*\s)$/,
    (state, _match, start, end) => {
      const tr = state.tr.insert(start - 1, nodes.horizontalRule.create());
      return tr.delete(tr.mapping.map(start), tr.mapping.map(end));
    },
  ),
];
blockRules.forEach((rule) => {
  rule.inCodeMark = false;
});

const typingRules = inputRules({
  rules: [
    ...blockRules,
    markRule(/(?:^|\s)(\*\*(?!\s+\*\*)([^*]+)\*\*)$/, marks.bold),
    markRule(/(?:^|\s)(__(?!\s+__)([^_]+)__)$/, marks.bold),
    markRule(/(?:^|\s)(\*(?!\s+\*)([^*]+)\*)$/, marks.italic),
    markRule(/(?:^|\s)(_(?!\s+_)([^_]+)_)$/, marks.italic),
    markRule(/(?:^|\s)(~~(?!\s+~~)([^~]+)~~)$/, marks.strike),
    markRule(/(?:^|[^`])(`([^`]+)`)$/, marks.code),
    // A space links the address before it, and is not part of a link itself.
    new InputRule(
      /\s$/,
      ({ tr }, _match, start, end, text) => {
        // An input method has put the space in the text already.
        if (text) tr.insertText(text, start, end);
        const { nodeAfter } = tr.doc.resolve(start + 1);
        const goesOn = nodeAfter && marks.link.isInSet(nodeAfter.marks);
        if (tr.doc.rangeHasMark(start, start + 1, marks.link) && !goesOn) {
          return tr.removeMark(start, start + 1, marks.link);
        }
        return linkWord(tr, start) ? tr : null;
      },
      { undoable: false, inCodeMark: false },
    ),
  ],
});

/* Keys */

/** The cursor's place, when there is a cursor in a block of text. */
const cursorOf = ({ selection }: EditorState) =>
  selection instanceof TextSelection ? selection.$cursor : null;

/** ``` and Enter: a code block, as with a space. */
const startCode: Command = (state, dispatch) => {
  const $cursor = cursorOf(state);
  const fence = /^(?:```|~~~)([a-z]+)?$/.exec($cursor?.parent.textContent ?? "");
  if (!$cursor || !fence || $cursor.parent.type !== nodes.paragraph) {
    return false;
  }
  return chain((now, send) => {
    send?.(now.tr.delete($cursor.start(), $cursor.end()));
    return true;
  }, setBlockType(nodes.codeBlock, languageOf(fence)))(state, dispatch);
};

/** The third Enter at the end of a code block leaves it. */
const leaveCode: Command = (state, dispatch) => {
  const $cursor = cursorOf(state);
  if (
    !$cursor?.parent.type.spec.code ||
    $cursor.pos < $cursor.end() ||
    !$cursor.parent.textContent.endsWith("\n\n")
  ) {
    return false;
  }
  return chain((now, send) => {
    send?.(now.tr.delete($cursor.pos - 2, $cursor.pos));
    return true;
  }, exitCode)(state, dispatch);
};

const insertBreak: Command = (state, dispatch) => {
  const { $from, $to } = state.selection;
  const kept = state.storedMarks ?? ($to.parentOffset ? $from.marks() : []);
  const tr = state.tr.replaceSelectionWith(nodes.hardBreak.create(), false);
  dispatch?.(tr.ensureMarks(kept).scrollIntoView());
  return true;
};

/** A new line keeps bold and the like, but not a link. */
const endLink =
  (command: Command): Command =>
  (state, dispatch) =>
    command(
      state,
      dispatch &&
        ((tr) =>
          dispatch(
            tr.storedMarks
              ? tr.setStoredMarks(marks.link.removeFromSet(tr.storedMarks))
              : tr,
          )),
    );

const enter = chain(
  linkWordBefore,
  endLink(
    chainCommands(
      startCode,
      leaveCode,
      newlineInCode,
      splitListItemKeepMarks(nodes.listItem),
      createParagraphNear,
      liftEmptyBlock,
      splitBlockKeepMarks,
    ),
  ),
);
const lineBreak = chain(
  linkWordBefore,
  endLink(chainCommands(exitCode, insertBreak)),
);

/** At the start: an empty first heading or a code block becomes a paragraph. */
const clearAtStart: Command = (state, dispatch) => {
  const $cursor = cursorOf(state);
  if (!$cursor || $cursor.parentOffset > 0) return false;
  const { type, content } = $cursor.parent;
  const isFirst = $cursor.pos === Selection.atStart(state.doc).from;
  const clears = type.spec.code
    ? isFirst || !content.size
    : type === nodes.heading && isFirst && !content.size;
  return clears && setBlock(nodes.paragraph)(state, dispatch);
};

/** At the start of a list item, or of the block after a list. */
const backspaceAtList: Command = (state, dispatch, view) => {
  const $cursor = cursorOf(state);
  if (!$cursor || $cursor.parentOffset > 0) return false;
  if ($cursor.node(-1).type === nodes.listItem) {
    return (
      $cursor.index(-1) === 0 && liftListItem(nodes.listItem)(state, dispatch)
    );
  }
  const before = state.doc.resolve($cursor.before()).nodeBefore;
  return (
    !!before?.type.isInGroup("list") &&
    joinTextblockBackward(state, dispatch, view)
  );
};

/** At the end of a list item: brings the next item's text up. */
const deleteAtListItem: Command = (state, dispatch, view) => {
  const $cursor = cursorOf(state);
  if (!$cursor || $cursor.node(-1).type !== nodes.listItem) return false;
  let depth = $cursor.depth;
  while (depth > 0 && !state.doc.resolve($cursor.after(depth)).nodeAfter) {
    depth--;
  }
  const next = depth && state.doc.resolve($cursor.after(depth)).nodeAfter;
  return (
    !!next &&
    next.type === nodes.listItem &&
    joinTextblockForward(state, dispatch, view)
  );
};

/** Tab at the start of the block after a list moves it into the last item. */
const tabIntoList: Command = (state, dispatch) => {
  const $cursor = cursorOf(state);
  if (!$cursor || $cursor.parentOffset > 0) return false;
  const from = $cursor.before();
  const before = state.doc.resolve(from).nodeBefore;
  if (!before?.type.isInGroup("list")) return false;
  const tr = state.tr.delete(from, $cursor.after());
  // Two steps back: over the end of the list and of its last item.
  tr.insert(from - 2, $cursor.parent);
  tr.setSelection(TextSelection.create(tr.doc, from - 1));
  dispatch?.(tr.scrollIntoView());
  return true;
};

const arrowDown: Command = (state, dispatch) => {
  const $cursor = cursorOf(state);
  if (!$cursor?.parent.type.spec.code || $cursor.pos < $cursor.end()) {
    return false;
  }
  const $after = state.doc.resolve($cursor.after());
  if (!$after.nodeAfter) return exitCode(state, dispatch);
  dispatch?.(state.tr.setSelection(Selection.near($after)).scrollIntoView());
  return true;
};

/** A first code block has no place before it to type in: makes one. */
const arrowUp: Command = ({ doc, selection, tr }, dispatch) => {
  const { $from, empty } = selection;
  if (!empty || $from.pos !== 1 || !$from.parent.type.spec.code) return false;
  tr.insert(0, nodes.paragraph.create());
  tr.setSelection(Selection.atStart(tr.doc));
  dispatch?.(tr.scrollIntoView());
  return doc !== tr.doc;
};

/** At a paragraph's end, a space leaves the link or the code. */
const arrowRight: Command = (state, dispatch) => {
  const $cursor = cursorOf(state);
  if (!$cursor || $cursor.pos < $cursor.end()) return false;
  const { link, code } = marks;
  const now = $cursor.marks();
  const kept = code.removeFromSet(link.removeFromSet(now));
  if (kept.length === now.length) return false;
  const tr = state.tr.insert($cursor.pos, schema.text(" ", kept));
  dispatch?.(tr.scrollIntoView());
  return true;
};

const backspace = chainCommands(
  undoInputRule,
  clearAtStart,
  backspaceAtList,
);

// Where one of these does nothing, `baseKeymap` has the key next.
const keys: Record<string, Command> = {
  "Mod-b": commands.bold,
  "Mod-i": commands.italic,
  "Mod-u": commands.underline,
  "Mod-e": toggle(marks.code),
  "Mod-Shift-s": commands.strike,
  "Mod-Alt-0": setBlock(nodes.paragraph),
  "Mod-Alt-2": commands.heading2,
  "Mod-Alt-3": commands.heading3,
  "Mod-Alt-c": toggleBlock(nodes.codeBlock),
  "Mod-Shift-7": commands.orderedList,
  "Mod-Shift-8": commands.bulletList,
  "Mod-Shift-b": commands.quote,
  "Mod-z": undo,
  "Mod-Shift-z": redo,
  "Mod-y": redo,
  Enter: enter,
  "Shift-Enter": lineBreak,
  "Mod-Enter": lineBreak,
  Tab: chainCommands(sinkListItem(nodes.listItem), tabIntoList),
  "Shift-Tab": liftListItem(nodes.listItem),
  Backspace: backspace,
  "Mod-Backspace": backspace,
  "Shift-Backspace": backspace,
  Delete: deleteAtListItem,
  "Mod-Delete": deleteAtListItem,
  ArrowDown: arrowDown,
  ArrowUp: arrowUp,
  ArrowRight: arrowRight,
};

/* The editor's state */

/** Copied text: a line for each list item, a blank line between other blocks. */
function plainText(content: Fragment, inItem = false): string {
  let text = "";
  content.forEach((node, _offset, index) => {
    if (node.isInline) text += node.text ?? "\n";
    else {
      const isItem = node.type === nodes.listItem;
      if (index > 0) text += isItem || inItem ? "\n" : "\n\n";
      text += plainText(node.content, isItem);
    }
  });
  return text;
}

const editing = new Plugin({
  // What a typing rule does is a step of its own to undo, after what was typed.
  // This filter doesn't see the last paragraph this plugin adds: that stays in it.
  filterTransaction(tr) {
    if (tr.getMeta(typingRules)) closeHistory(tr);
    return true;
  },
  props: {
    /** Puts what was typed in the text before a typing rule changes it. */
    handleTextInput(view, from, to, text, deflt) {
      const { handleTextInput } = typingRules.props;
      const run = (
        dispatch: (tr: Transaction) => void,
        ...typed: [from: number, to: number, text: string]
      ) =>
        handleTextInput?.call(
          typingRules,
          { state: view.state, composing: view.composing, dispatch } as EditorView,
          ...typed,
          deflt,
        );
      let isRule = false;
      run(
        (tr) => {
          isRule = !!tr.getMeta(typingRules);
        },
        from,
        to,
        text,
      );
      if (!isRule) return false;
      view.dispatch(view.state.tr.insertText(text, from, to));
      const end = from + text.length;
      run(view.dispatch.bind(view), end, end, "");
      return true;
    },
    clipboardTextSerializer: (slice) => plainText(slice.content),
    transformPasted: ({ content, openStart, openEnd }) =>
      new Slice(withLinks(content), openStart, openEnd),
    // An address pasted over text links the text.
    handlePaste(view, _event, slice) {
      const { from, to, empty } = view.state.selection;
      const text = slice.content.textBetween(0, slice.content.size, "\n");
      const href = wholeAddress(text.trim());
      if (empty || !href) return false;
      const { tr } = view.state;
      tr.addMark(from, to, marks.link.create({ href }));
      // Code and rules can't have a link: there the address replaces them.
      if (!tr.doc.rangeHasMark(from, to, marks.link)) return false;
      view.dispatch(tr.scrollIntoView());
      return true;
    },
    handleDOMEvents: {
      /*
       * Android deletes in the page first; read that at once, before the
       * cursor is put back. From TipTap's createAndroidDeletePlugin, MIT,
       * Copyright (c) 2025, Tiptap GmbH.
       */
      input(view, event) {
        if (
          /android/i.test(navigator.userAgent) &&
          (event as InputEvent).inputType === "deleteContentBackward"
        ) {
          const { domObserver } = view as EditorView & {
            domObserver: { forceFlush: () => void; flush: () => void };
          };
          domObserver.forceFlush();
          domObserver.flush();
        }
        return false;
      },
    },
  },
  appendTransaction(transactions, before, state) {
    if (!transactions.some((transaction) => transaction.docChanged)) return;
    const { doc, tr } = state;
    const needsLast = doc.lastChild?.type !== nodes.paragraph;
    // Everything was selected and deleted: a plain paragraph is left.
    const { from, to, empty } = before.selection;
    const hadAll =
      from <= Selection.atStart(before.doc).from &&
      to >= Selection.atEnd(before.doc).to;
    if (!empty && hadAll && isBlank(doc) && !isBlank(before.doc)) {
      const plain = nodes.paragraph.create();
      const left = Fragment.from(needsLast ? [plain, plain] : plain);
      if (!doc.content.eq(left)) {
        tr.replaceWith(0, doc.content.size, left);
        tr.setSelection(Selection.atStart(tr.doc));
      }
      return tr.setStoredMarks([]);
    }
    if (!needsLast) return;
    tr.insert(doc.content.size, nodes.paragraph.create());
    // Backspace after a typing rule takes this paragraph back with it.
    const rule = typingRules.getState(state);
    if (!rule) return tr;
    const { steps, docs } = rule.transform;
    return tr.setMeta(typingRules, {
      ...rule,
      transform: {
        steps: [...steps, ...tr.steps],
        docs: [...docs, ...tr.docs],
      },
    });
  },
});

export const createState = (doc: Node) =>
  EditorState.create({
    doc,
    plugins: [
      // Before the typing rules, whose text input it handles.
      editing,
      typingRules,
      keymap(keys),
      keymap(baseKeymap),
      history(),
    ],
  });
