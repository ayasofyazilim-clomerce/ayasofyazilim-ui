import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { DateEntry } from "../../date-picker";
import {
  datePartToFocus,
  type DateQuestion,
  isDateOpen,
  questionAfter,
  questionAfterSave,
} from "../../date-picker/entry-check.internal";
import type { CellEditing, RowEditor } from "./use-editing";

const DEBOUNCE_DELAY = 150;

const asText = (value: unknown) => String(value ?? "");

type CellOptions = {
  onUpdate: ((value: unknown) => void) | undefined;
  validate: (value: unknown) => string | null;
  dateMessage: (entry: DateEntry) => string;
  /** The cell's place in the grid; undefined for a renderer used on its own. */
  editing: CellEditing | undefined;
};
type CellView = {
  setValue: (value: unknown) => void;
  setError: (error: string | null) => void;
  /** The date picker reads its value only when it mounts. */
  mountPicker: () => void;
  /** An input keeps a text it can't read when it gets an empty value. */
  mountInput: () => void;
};

/** What a cell's editor holds, and what of it the row gets. */
class CellEditor implements RowEditor {
  box: HTMLElement | null = null;
  options!: CellOptions;
  /** What the cell shows, as the row would get it. */
  private value: unknown;
  /** The last value sent up. Another one that comes down is from outside. */
  sent: unknown;
  private error: string | null = null;
  private isUnread = false;
  private entry: DateEntry | undefined;
  private question: DateQuestion;
  private blockedAt = -Infinity;
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** Had a problem, and has not sent a value since. */
  private isUnsent = false;

  constructor(
    value: unknown,
    private view: CellView
  ) {
    this.value = value;
    this.sent = value;
  }

  private hasProblem() {
    return this.error !== null || isDateOpen(this.entry, this.question);
  }

  isOpen = () => this.isUnsent;

  /**
   * The user changed the value. `isUnread`: the control shows a text that it
   * does not give, and `next` is what it gives instead.
   */
  change(next: unknown, isUnread = false) {
    const { editing, validate } = this.options;
    // A cell that shows what was loaded is not wrong, whatever that was.
    const isLoaded =
      !isUnread && editing && asText(next) === asText(editing.loaded);
    this.isUnread = isUnread;
    this.value = isLoaded ? editing.loaded : next;
    this.error = isLoaded ? null : validate(next);
    this.view.setValue(this.value);
    if (!this.settle()) this.sendSoon();
  }

  /** What the box of a date holds changed. `change` may come before or after. */
  changeEntry = (entry: DateEntry) => {
    // Without a row there is no Save that could ask about it.
    if (!this.options.editing) return;
    this.entry = entry;
    this.question = questionAfter(entry, this.question);
    // The value may be the one from before: then no `change` follows.
    if (!this.settle() && this.isUnsent) this.sendSoon();
  };

  /** Returns whether there is a problem: nothing may be sent then. */
  private settle() {
    const hasProblem = this.hasProblem();
    if (this.error !== null || !hasProblem) this.view.setError(this.error);
    if (!hasProblem) return false;
    this.stopTimer();
    this.open();
    return true;
  }

  private open() {
    const { editing } = this.options;
    this.isUnsent = true;
    editing?.row.open(editing.rowId, this.isOnlyQuestion());
  }

  /** The value is fine, and the cell shows it: only nobody has asked yet. */
  private isOnlyQuestion() {
    return this.error === null && this.entry?.status === "adjusted";
  }

  private sendSoon() {
    this.stopTimer();
    this.timer = setTimeout(() => this.send(this.value), DEBOUNCE_DELAY);
  }

  private stopTimer() {
    clearTimeout(this.timer);
    this.timer = undefined;
  }

  private send(value: unknown) {
    this.stopTimer();
    this.isUnsent = false;
    this.sent = value;
    this.options.onUpdate?.(value);
  }

  /** One deliberate change, such as a toggle: it goes up at once. */
  changeNow(value: unknown) {
    this.value = value;
    this.view.setValue(value);
    this.send(value);
  }

  /** Sends what is still waiting. */
  flush = () => {
    if (this.timer !== undefined) this.send(this.value);
  };

  check = () => {
    if (this.error === null) {
      this.question = questionAfterSave(
        this.entry,
        this.question,
        this.blockedAt
      );
      if (this.entry && isDateOpen(this.entry, this.question)) {
        this.blockedAt = performance.now();
        this.view.setError(this.options.dateMessage(this.entry));
      }
    }
    if (this.hasProblem()) return false;
    this.view.setError(null);
    if (this.isUnsent) this.send(this.value);
    else this.flush();
    return true;
  };

  /** The error is on the page only now: on a slow one that is what counts. */
  errorShown() {
    if (this.blockedAt > -Infinity) this.blockedAt = performance.now();
  }

  reset = () => this.show(this.options.editing?.loaded);

  /** Shows a value from outside, and forgets all that was about the one before. */
  show(value: unknown) {
    this.stopTimer();
    // The box can differ from the value it was given, and that value from this
    // one: a cell that comes back to the page mounts with the row's change.
    if (this.entry || !Object.is(value, this.value)) this.view.mountPicker();
    if (this.isUnread) this.view.mountInput();
    this.isUnread = false;
    this.entry = undefined;
    this.question = undefined;
    this.error = null;
    this.value = value;
    this.sent = value;
    this.view.setValue(value);
    this.view.setError(null);
    if (!this.isUnsent) return;
    this.isUnsent = false;
    const { editing } = this.options;
    editing?.row.close(editing.rowId);
  }

  getBox = () => this.box;

  focus = () => {
    const part =
      datePartToFocus(this.box) ??
      this.box?.querySelector<HTMLElement>("input, button");
    part?.focus();
  };

  /** The editor is on the page, until the returned call. */
  join() {
    const { editing } = this.options;
    const leave = editing?.row.add(editing.rowId, this);
    // It can come back with its problem (`Activity`).
    if (this.hasProblem()) this.open();
    return () => {
      leave?.();
      this.stopTimer();
      const { editing } = this.options;
      if (!this.isUnsent || !editing) return;
      this.isUnsent = false;
      // The grid's Reset closed the row, and the cell goes because of that.
      if (!editing.row.has(editing.rowId)) return;
      // Nobody sees the problem any more: what was sent before it goes too.
      this.send(this.isOnlyQuestion() ? this.value : editing.loaded);
    };
  }
}

/**
 * The state of a cell's editor. A change goes up a moment after the last
 * keystroke, and never while the cell shows an error or an unfinished date.
 */
export function useCellEditor({
  value,
  initialError,
  editable,
  isEditing,
  ...options
}: CellOptions & {
  value: unknown;
  initialError: string | undefined;
  editable: boolean;
  isEditing: boolean;
}) {
  const [shown, setValue] = useState(value);
  const [error, setError] = useState<string | null>(initialError || null);
  const [pickerKey, setPickerKey] = useState(0);
  const [inputKey, setInputKey] = useState(0);
  const [editor] = useState(
    () =>
      new CellEditor(value, {
        setValue,
        setError,
        mountPicker: () => setPickerKey((key) => key + 1),
        mountInput: () => setInputKey((key) => key + 1),
      })
  );
  // Before the effect below, whose clean-up needs the options of its own render.
  useLayoutEffect(() => {
    editor.options = options;
  });

  const row = options.editing?.row;
  const rowId = options.editing?.rowId;
  const seenRef = useRef({ value, isEditing });
  useLayoutEffect(() => {
    if (!editable) return;
    const leave = editor.join();
    return () => {
      leave();
      // That the row then ends its editing is no Cancel.
      seenRef.current.isEditing = false;
    };
  }, [editor, editable, row, rowId]);

  useLayoutEffect(() => {
    if (error !== null) editor.errorShown();
  }, [editor, error]);

  useEffect(() => {
    const seen = seenRef.current;
    seenRef.current = { value, isEditing };
    if (!editable) {
      editor.show(value);
      return;
    }
    // A value from outside (new data, a save) wins over a keystroke still
    // waiting to be sent; the echo of the cell's own change does not reset it.
    const isFromOutside =
      !Object.is(value, editor.sent) &&
      !(isEditing && Object.is(value, seen.value));
    // The grid's Reset can drop a row that has no change yet, only a problem.
    const isDropped = seen.isEditing && !isEditing && editor.isOpen();
    if (isFromOutside || isDropped) {
      editor.show(value);
    }
  }, [editor, value, editable, isEditing]);

  return { editor, shown, error, pickerKey, inputKey };
}
