"use client";

import * as React from "react";
import type { Command } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import * as Toolbar from "radix-ui/toolbar";
import {
  Bold,
  Heading2,
  Heading3,
  Italic,
  Link2,
  Link2Off,
  List,
  ListOrdered,
  Quote,
  Redo2,
  Strikethrough,
  Underline,
  Undo2,
} from "lucide-react";
import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import { Input } from "@ayasofyazilim-clomerce/ui/components/input";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
} from "@ayasofyazilim-clomerce/ui/components/popover";
import { Skeleton } from "@ayasofyazilim-clomerce/ui/components/skeleton";
import { toggleVariants } from "@ayasofyazilim-clomerce/ui/components/toggle";
import { htmlContentClassName } from "@ayasofyazilim-clomerce/ui/custom/html-content";
import {
  ALLOWED_LINK,
  commands,
  createState,
  htmlOf,
  readHtml,
  setLink,
  toolbarState,
} from "@ayasofyazilim-clomerce/ui/custom/rich-text-engine.internal";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";

/**
 * A rich text editor on ProseMirror: headings, bold, italic, underline,
 * strikethrough, lists, quotes and links, with undo and redo. It reads and
 * writes HTML, and has no images.
 *
 * The editor exists only in the browser, so the server render shows `fallback`. Show what it writes with
 * `HtmlContent`, which sanitizes it and uses the same prose styles.
 */

export interface RichTextEditorLabels {
  toolbar: string;
  bold: string;
  italic: string;
  underline: string;
  strike: string;
  heading2: string;
  heading3: string;
  bulletList: string;
  orderedList: string;
  quote: string;
  link: string;
  removeLink: string;
  undo: string;
  redo: string;
  linkAddress: string;
  applyLink: string;
  cancel: string;
  invalidLink: string;
}

export const DEFAULT_RICH_TEXT_EDITOR_LABELS: RichTextEditorLabels = {
  toolbar: "Formatting",
  bold: "Bold",
  italic: "Italic",
  underline: "Underline",
  strike: "Strikethrough",
  heading2: "Heading",
  heading3: "Subheading",
  bulletList: "Bulleted list",
  orderedList: "Numbered list",
  quote: "Quote",
  link: "Link",
  removeLink: "Remove link",
  undo: "Undo",
  redo: "Redo",
  linkAddress: "Link address",
  applyLink: "Apply",
  cancel: "Cancel",
  invalidLink: "Enter a web or email address, such as https://example.com",
};

/** Each key from `labels`, else its English default. */
function resolveLabels(
  labels: Partial<RichTextEditorLabels> | undefined,
): RichTextEditorLabels {
  const resolved = { ...DEFAULT_RICH_TEXT_EDITOR_LABELS };
  for (const key of Object.keys(resolved) as (keyof RichTextEditorLabels)[]) {
    resolved[key] = labels?.[key] ?? resolved[key];
  }
  return resolved;
}

/** A link address the editor accepts, with https:// added when it has no scheme. */
function normalizeLink(address: string): string | undefined {
  const trimmed = address.trim();
  if (!trimmed) return undefined;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  return ALLOWED_LINK.test(withScheme) ? withScheme : undefined;
}

/** What ProseMirror needs from the page's CSS to edit text, with its own look off. */
const editingClassName =
  "relative break-words whitespace-break-spaces [font-variant-ligatures:none] [font-feature-settings:'liga'_0] [&_pre]:whitespace-pre-wrap [&_.ProseMirror-separator]:m-0! [&_.ProseMirror-separator]:inline! [&_.ProseMirror-separator]:size-0! [&_.ProseMirror-separator]:border-none! [&.ProseMirror-hideselection_*]:caret-transparent [&.ProseMirror-hideselection_*::selection]:bg-transparent";

type ToolbarState = ReturnType<typeof toolbarState>;

export interface RichTextEditorProps {
  /** The HTML to start with, when the editor keeps its own value. */
  defaultValue?: string;
  /** The HTML, when you keep the value: pair it with `onChange`. */
  value?: string;
  /** Called with the HTML after each change; "" when there is no text. */
  onChange?: (html: string) => void;
  /** Puts the HTML in a hidden input of this name, for a form post. */
  name?: string;
  /** Shows the text without letting anyone change it. */
  disabled?: boolean;
  /**
   * The editable area's id, for `aria-controls` or a link to it. A
   * `<label htmlFor>` can't name it (it isn't a form field): name it with
   * `aria-labelledby` or `aria-label`.
   */
  id?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  /** The toolbar's texts; every one has an English default. */
  labels?: Partial<RichTextEditorLabels>;
  /** Shown before the editor exists: on the server render and until it mounts. */
  fallback?: React.ReactNode;
  /** Classes for the frame around the toolbar and the text. */
  className?: string;
  /** Classes for the editable area, such as a minimum height. */
  contentClassName?: string;
}

/** Marks a change that came in through `value`, which isn't sent back. */
const FROM_OUTSIDE = "fromOutside";

/** The toolbar's old state when nothing in it changed, so it isn't drawn again. */
function keepSame(shown: ToolbarState | null, next: ToolbarState) {
  const keys = Object.keys(next) as (keyof ToolbarState)[];
  return shown && keys.every((key) => shown[key] === next[key]) ? shown : next;
}

/** A rich text editor that reads and writes HTML. */
function RichTextEditor({
  defaultValue,
  value,
  onChange,
  name,
  disabled = false,
  id,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "aria-describedby": ariaDescribedBy,
  "aria-invalid": ariaInvalid,
  labels: labelsProp,
  fallback,
  className,
  contentClassName,
}: RichTextEditorProps) {
  const labels = resolveLabels(labelsProp);
  const [html, setHtml] = React.useState(value ?? defaultValue ?? "");
  // The last HTML the editor sent, so a `value` that only echoes it back
  // doesn't reset the content (and the cursor).
  const sent = React.useRef(html);

  const attributes = React.useMemo(() => {
    const result: Record<string, string> = {
      role: "textbox",
      "aria-multiline": "true",
      class: cn(
        htmlContentClassName,
        editingClassName,
        "min-h-40 px-3 py-2 outline-none",
        contentClassName,
      ),
    };
    if (id) result.id = id;
    if (ariaLabel) result["aria-label"] = ariaLabel;
    if (ariaLabelledBy) result["aria-labelledby"] = ariaLabelledBy;
    if (ariaDescribedBy) result["aria-describedby"] = ariaDescribedBy;
    if (ariaInvalid) result["aria-invalid"] = "true";
    if (disabled) result["aria-disabled"] = "true";
    else result.tabindex = "0";
    return result;
  }, [
    id,
    ariaLabel,
    ariaLabelledBy,
    ariaDescribedBy,
    ariaInvalid,
    disabled,
    contentClassName,
  ]);

  // What the view reads when it needs it, so it isn't made again for new props.
  const latest = React.useRef({ onChange, attributes, disabled });
  React.useEffect(() => {
    latest.current = { onChange, attributes, disabled };
  });

  const [view, setView] = React.useState<EditorView | null>(null);
  const [toolbar, setToolbar] = React.useState<ToolbarState | null>(null);
  React.useEffect(() => {
    // The last HTML sent, not `defaultValue`: this runs again with the state
    // kept in Strict Mode and when `Activity` shows the editor again.
    const start = readHtml(sent.current);
    const next = new EditorView(null, {
      state: createState(start.doc),
      attributes: () => latest.current.attributes,
      editable: () => !latest.current.disabled,
      dispatchTransaction(transaction) {
        const before = next.state.doc;
        next.updateState(next.state.apply(transaction));
        const { state } = next;
        setToolbar((shown) => keepSame(shown, toolbarState(state)));
        if (state.doc === before || transaction.getMeta(FROM_OUTSIDE)) return;
        sent.current = htmlOf(state.doc);
        setHtml(sent.current);
        latest.current.onChange?.(sent.current);
      },
    });
    // The HTML as the editor keeps it, without what it dropped (images, say).
    sent.current = start.html;
    setHtml(start.html);
    setToolbar(toolbarState(next.state));
    setView(next);
    return () => next.destroy();
  }, []);

  // When `Activity` shows the editor again, `view` is the destroyed one for
  // one render: the effects below leave that one alone.
  React.useEffect(() => {
    if (view && !view.isDestroyed) view.setProps({});
  }, [view, attributes, disabled]);

  React.useEffect(() => {
    if (!view || view.isDestroyed) return;
    if (value === undefined || value === sent.current) return;
    // What the editor kept, as at the start, so the form posts what it shows.
    const next = readHtml(value);
    if (next.html === sent.current) return;
    sent.current = next.html;
    setHtml(next.html);
    const { tr } = view.state;
    view.dispatch(
      tr
        .replaceWith(0, tr.doc.content.size, next.doc.content)
        .setMeta(FROM_OUTSIDE, true),
    );
  }, [view, value]);

  const host = React.useCallback(
    (element: HTMLDivElement | null) => {
      if (view) element?.replaceChildren(view.dom);
    },
    [view],
  );

  const hidden = name ? (
    <input type="hidden" name={name} value={html} disabled={disabled} />
  ) : null;

  if (!view || !toolbar) {
    return (
      <div
        data-slot="rich-text-editor"
        data-pending="true"
        className={cn("rounded-md border border-input bg-field", className)}
      >
        {fallback ?? <Skeleton className="h-52 w-full" />}
        {hidden}
      </div>
    );
  }

  return (
    <div
      data-slot="rich-text-editor"
      data-disabled={disabled ? "true" : undefined}
      className={cn(
        "rounded-md border border-input bg-background shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50",
        ariaInvalid && "border-destructive",
        disabled && "opacity-50",
        className,
      )}
    >
      <RichTextToolbar
        view={view}
        state={toolbar}
        labels={labels}
        disabled={disabled}
      />
      <div ref={host} />
      {hidden}
    </div>
  );
}

function ToolbarToggle({
  label,
  pressed,
  disabled,
  onClick,
  expanded,
  children,
}: {
  label: string;
  pressed: boolean;
  disabled: boolean;
  onClick: () => void;
  /** For a button that opens a dialog: whether it is open. */
  expanded?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Toolbar.Button
      type="button"
      aria-label={label}
      title={label}
      // A button that opens a dialog says so instead of being a toggle.
      aria-pressed={expanded === undefined ? pressed : undefined}
      aria-haspopup={expanded === undefined ? undefined : "dialog"}
      aria-expanded={expanded}
      data-state={pressed ? "on" : "off"}
      disabled={disabled}
      onClick={onClick}
      className={toggleVariants({ size: "sm" })}
    >
      {children}
    </Toolbar.Button>
  );
}

function ToolbarAction({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Toolbar.Button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={toggleVariants({ size: "sm" })}
    >
      {children}
    </Toolbar.Button>
  );
}

function RichTextToolbar({
  view,
  state,
  labels,
  disabled,
}: {
  view: EditorView;
  state: ToolbarState;
  labels: RichTextEditorLabels;
  disabled: boolean;
}) {
  const [linkOpen, setLinkOpen] = React.useState(false);
  const run = (command: Command) => () => {
    view.focus();
    command(view.state, view.dispatch, view);
  };

  return (
    <Popover open={linkOpen} onOpenChange={setLinkOpen}>
      <PopoverAnchor asChild>
        <Toolbar.Root
          aria-label={labels.toolbar}
          className="flex flex-wrap items-center gap-0.5 border-b border-input p-1"
        >
          <ToolbarToggle
            label={labels.bold}
            pressed={state.bold}
            disabled={disabled}
            onClick={run(commands.bold)}
          >
            <Bold />
          </ToolbarToggle>
          <ToolbarToggle
            label={labels.italic}
            pressed={state.italic}
            disabled={disabled}
            onClick={run(commands.italic)}
          >
            <Italic />
          </ToolbarToggle>
          <ToolbarToggle
            label={labels.underline}
            pressed={state.underline}
            disabled={disabled}
            onClick={run(commands.underline)}
          >
            <Underline />
          </ToolbarToggle>
          <ToolbarToggle
            label={labels.strike}
            pressed={state.strike}
            disabled={disabled}
            onClick={run(commands.strike)}
          >
            <Strikethrough />
          </ToolbarToggle>
          <Toolbar.Separator className="mx-1 h-5 w-px bg-border" />
          <ToolbarToggle
            label={labels.heading2}
            pressed={state.heading2}
            disabled={disabled}
            onClick={run(commands.heading2)}
          >
            <Heading2 />
          </ToolbarToggle>
          <ToolbarToggle
            label={labels.heading3}
            pressed={state.heading3}
            disabled={disabled}
            onClick={run(commands.heading3)}
          >
            <Heading3 />
          </ToolbarToggle>
          <ToolbarToggle
            label={labels.bulletList}
            pressed={state.bulletList}
            disabled={disabled}
            onClick={run(commands.bulletList)}
          >
            <List />
          </ToolbarToggle>
          <ToolbarToggle
            label={labels.orderedList}
            pressed={state.orderedList}
            disabled={disabled}
            onClick={run(commands.orderedList)}
          >
            <ListOrdered />
          </ToolbarToggle>
          <ToolbarToggle
            label={labels.quote}
            pressed={state.quote}
            disabled={disabled}
            onClick={run(commands.quote)}
          >
            <Quote />
          </ToolbarToggle>
          <Toolbar.Separator className="mx-1 h-5 w-px bg-border" />
          <ToolbarToggle
            label={labels.link}
            pressed={state.link}
            // Without a selection or a link under the cursor there is
            // nothing to link.
            disabled={disabled || (state.empty && !state.link)}
            expanded={linkOpen}
            onClick={() => setLinkOpen(true)}
          >
            <Link2 />
          </ToolbarToggle>
          <ToolbarAction
            label={labels.removeLink}
            disabled={disabled || !state.link}
            onClick={run(commands.removeLink)}
          >
            <Link2Off />
          </ToolbarAction>
          <Toolbar.Separator className="mx-1 h-5 w-px bg-border" />
          <ToolbarAction
            label={labels.undo}
            disabled={disabled || !state.canUndo}
            onClick={run(commands.undo)}
          >
            <Undo2 />
          </ToolbarAction>
          <ToolbarAction
            label={labels.redo}
            disabled={disabled || !state.canRedo}
            onClick={run(commands.redo)}
          >
            <Redo2 />
          </ToolbarAction>
        </Toolbar.Root>
      </PopoverAnchor>
      <PopoverContent
        align="start"
        className="w-80"
        // Back to the text, where the link is, rather than the page.
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (!view.isDestroyed) view.focus();
        }}
      >
        {linkOpen ? (
          <LinkForm
            href={state.href}
            labels={labels}
            onApply={(href) => run(setLink(href))()}
            onDone={() => setLinkOpen(false)}
          />
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

function LinkForm({
  href: current = "",
  labels,
  onApply,
  onDone,
}: {
  /** The address of the link that is there. */
  href?: string;
  labels: RichTextEditorLabels;
  onApply: (href: string) => void;
  onDone: () => void;
}) {
  const inputId = React.useId();
  const errorId = React.useId();
  const [address, setAddress] = React.useState(current);
  const [invalid, setInvalid] = React.useState(false);

  const apply = () => {
    const href = normalizeLink(address);
    if (!href) {
      setInvalid(true);
      return;
    }
    onApply(href);
    onDone();
  };

  return (
    // Not a <form>: the editor often sits in the app's own form.
    <div
      className="grid gap-2"
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          apply();
        }
      }}
    >
      <label htmlFor={inputId} className="text-sm font-medium">
        {labels.linkAddress}
      </label>
      <Input
        id={inputId}
        type="url"
        inputMode="url"
        autoFocus
        value={address}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? errorId : undefined}
        onChange={(event) => {
          setAddress(event.target.value);
          setInvalid(false);
        }}
      />
      {invalid ? (
        <p id={errorId} className="text-sm text-destructive">
          {labels.invalidLink}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onDone}>
          {labels.cancel}
        </Button>
        <Button type="button" size="sm" onClick={apply}>
          {labels.applyLink}
        </Button>
      </div>
    </div>
  );
}

export { RichTextEditor };
