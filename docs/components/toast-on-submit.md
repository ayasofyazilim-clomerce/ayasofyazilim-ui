# toastOnSubmit

`toastOnSubmit` from `@ayasofyazilim-clomerce/ui/custom/toast-on-submit` shows submitted values as formatted JSON in a toast, with a copy button (`CodeBlock`) and a note that the form is not connected to an API. It is a stand-in `onSubmit` while a form has no backend yet, and a quick way to see what a form produces.

## When to use

- A form under construction, a demo or a story: call it from the submit handler with the values.
- Not for real submit feedback. Once the form saves, show the result with `toast.success` or `toast.error`.

## Minimal example

```tsx
import { Toaster } from "@ayasofyazilim-clomerce/ui/components/sonner";
import { toastOnSubmit } from "@ayasofyazilim-clomerce/ui/custom/toast-on-submit";

// Once in the app's layout:
<Toaster />;

// In a client component:
<SchemaForm schema={schema} onSubmit={({ formData }) => toastOnSubmit(formData)} />;
```

Translated:

```tsx
toastOnSubmit(values, {
  labels: { title: t.SubmittedValues, note: t.NotConnected, copy: t.Copy, copied: t.Copied },
});
```

## Arguments

`toastOnSubmit(data, options?)` returns the toast's id (for `toast.dismiss(id)`).

| Argument | Type | Default | Notes |
| --- | --- | --- | --- |
| `data` | `unknown` | required | Shown as `JSON.stringify(data, null, 2)`; a value JSON cannot encode (a cycle, `undefined`) is shown as `String(data)`. |
| `options.labels` | `ToastOnSubmitLabels` | English | `title` "You submitted these values", `note` "This form is not connected to an API." (an empty string hides it), `copy` "Copy", `copied` "Copied". |
| `options.duration` | `number` | `Infinity` | Milliseconds; by default the toast stays until it is closed. |

The defaults are in `DEFAULT_TOAST_ON_SUBMIT_LABELS`.

## Common mistakes

- Calling it from a server component or a server action. The module is a client module: call it in the browser, from an event handler.
- Forgetting the `Toaster`. Without it nothing is shown.
- Passing it straight as a handler (`onSubmit={toastOnSubmit}`). A handler's second argument (often the event) would arrive as `options`; wrap it: `(values) => toastOnSubmit(values)`.
- Leaving it in a form that saves. The note tells the user nothing was sent.
