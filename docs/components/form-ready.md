# FormReadyComponent

`FormReadyComponent` from `@ayasofyazilim-clomerce/ui/custom/form-ready` shows its children (usually a form) dimmed behind a message while something the form needs is missing, such as "There are no categories yet" with a link to create one. It is not a client module, so a server component can render it.

## When to use

- A create form that cannot be used yet because a list it picks from is empty, or a prerequisite is not set up.
- The user should still see what the form looks like, and get one clear way to fix what is missing.
- Not for loading states (use `Skeleton`) or for errors (use [`ErrorComponent`](error-component.md)).

## Minimal example

```tsx
import { buttonVariants } from "@ayasofyazilim-clomerce/ui/components/button";
import { FormReadyComponent } from "@ayasofyazilim-clomerce/ui/custom/form-ready";
import { FolderX } from "lucide-react";
import Link from "next/link";

<FormReadyComponent
  active={categories.length === 0}
  content={{
    icon: <FolderX className="size-20 text-muted-foreground" />,
    title: t.NoCategoriesTitle,
    message: t.NoCategoriesMessage,
    action: canCreate ? (
      <Link href="/categories/new" className={buttonVariants({ variant: "link" })}>
        {t.NewCategory}
      </Link>
    ) : null,
  }}
>
  <ProductForm categories={categories} />
</FormReadyComponent>;
```

## Props

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `children` | `ReactNode` | required | What is covered. |
| `active` | `boolean` | required | Covers the children while true. |
| `content` | `{ icon?, title, message?, action? } \| null` | required | All `ReactNode`. With `null` the children are shown as they are. |
| `variant` | `"default" \| "compact"` | `"default"` | `compact` has smaller text, less padding and a lighter overlay, for a small card. |
| `className` | `string` | none | Merged onto the wrapper while covered. |

## Behaviour

- While covered, the children are `inert` and `aria-hidden`: they cannot be clicked, focused or read by assistive technology, so only the message and its action are reachable.
- The overlay is `bg-background` at 90 % (`compact`: 50 %), the title `text-foreground` and the message `text-muted-foreground`, so light and dark themes both work.
- The title is an `h2`.
- Switching `active` swaps the wrapper in or out, so the children mount again (and lose their state).

## Common mistakes

- Expecting the covered form to keep state when `active` changes. Decide `active` from data on the server, before the form is used.
- Putting the only way forward inside the children. They are inert while covered; put it in `content.action`.
