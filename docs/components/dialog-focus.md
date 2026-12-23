# Dialog focus

Where keyboard focus goes when a `Dialog`, `AlertDialog`, `Sheet` or `Drawer` closes, and how to choose another place. It
holds for everything built on them too: `CommandDialog`, `useConfirm`, the phone sidebar, the `TanstackTable` dialogs.

## The rule

- **With a trigger** (`DialogTrigger`, `SheetTrigger` …): focus goes to the trigger. That is Radix's own behaviour. If
  the trigger cannot take focus, the next rule applies.
- **Opened from state:** focus returns to what had it before the dialog opened. You do not have to do anything.

```tsx
const [open, setOpen] = useState(false);

<Button onClick={() => setOpen(true)}>Delete</Button>
<AlertDialog open={open} onOpenChange={setOpen}>…</AlertDialog>
```

| Opened from | Focus goes to |
| --- | --- |
| A button or a link | That element |
| A shortcut | The field or element that had focus |
| A dropdown or submenu item | The menu's button |
| A button in an open sheet or dialog | That button; if it is gone or disabled, the sheet or dialog itself |
| An element that is now gone, disabled or hidden | Nothing: focus stays on the page's body |

The page does not scroll. A `modal={false}` dialog that closes because of a click on the page leaves focus where the
click put it.

## Choosing another place

`onCloseAutoFocus` on the content runs first. Call `event.preventDefault()` and move focus yourself:

```tsx
<AlertDialogContent
  onCloseAutoFocus={(event) => {
    if (rowStillExists) return;
    event.preventDefault();
    headingRef.current?.focus();
  }}
>
```

Focus that you move after the dialog has closed also stays where you put it.

## An opener that opens on focus

Closing the dialog focuses the opener, so its `onFocus` runs again. **If that handler opens the dialog, the dialog opens
again on every close.** Open it on click instead, or keep focus off the opener:

```tsx
<Input readOnly onFocus={() => setOpen(true)} />
<Dialog open={open} onOpenChange={setOpen}>
  <DialogContent onCloseAutoFocus={(event) => event.preventDefault()}>…</DialogContent>
</Dialog>
```

A tooltip on the opener can show for the same reason.

## A row that is deleted later

If the request ends after the dialog has closed, focus is already back on the row's button and is lost when the row goes.
Move focus after you remove the row, for example to the table's heading.

## Limits

Focus stays on the page's body when:

- one dialog replaces another in the same moment and the app has turned animations off;
- the opener is in a popover that closes in the same click;
- a route's loading state is itself a `Sheet`;
- the opener is a context menu item, or is inside a shadow root or another document (an `iframe`);
- the dialog opens a moment after its menu closed (after an `await`, say) and the menu's button has an `id` of its own;
- the click disabled the opener before the dialog opened;
- the browser did not focus the opener: Safari does not focus a button on a mouse click.

When a dialog is opened again from another button during its exit animation, focus can return to the first button.

## In tests

Focus returns a moment after the dialog closes. Wait for it:

```tsx
await user.keyboard("{Escape}");
await waitFor(() => expect(openButton).toHaveFocus());
```
