# TreeSelect

`TreeSelect` from `@ayasofyazilim-clomerce/ui/custom/tree-select` is a form field, always visible on the page, where a person ticks several leaves in a tree of groups. It is not a drop-down that opens a tree. The app holds the value: a list of leaf ids.

## When to use

- Several choices from a category tree of a few dozen leaves, at any depth, in a form.
- A flat list that opens from a field: use `MultiSelect`.
- Check boxes that also tick whole groups: use `CheckboxTree`.
- A file-explorer or editor tree, with arrow keys and drag and drop: use [`Tree`](tree.md).

## Minimal example

```tsx
import {
  TreeSelect,
  type TreeSelectNode,
} from "@ayasofyazilim-clomerce/ui/custom/tree-select";

const returnReasons: TreeSelectNode[] = [
  {
    id: "delivery",
    label: "Delivery",
    children: [
      { id: "late", label: "Arrived late" },
      {
        id: "box",
        label: "Box damaged",
        description: "The outer box was torn or wet",
      },
    ],
  },
];

const [value, setValue] = useState<string[]>([]);

<h3 id="return-reasons">Return reasons</h3>
<TreeSelect
  id="reasons"
  aria-labelledby="return-reasons"
  nodes={returnReasons}
  value={value}
  onValueChange={setValue}
/>;
```

Name the field with `aria-labelledby` or `aria-label`. A `<label htmlFor>` (and so `FormLabel` by itself) can't name a group of check boxes. Inside `FormControl`, give the visible name an `id` and pass that as `aria-labelledby`; `id`, `aria-describedby` and `aria-invalid` arrive by themselves.

## One search box over two fields

Hold the text in the screen, hide the built-in boxes with `showSearch={false}`, and announce one total. A field without its own box announces nothing.

```tsx
import { foldNavText } from "@ayasofyazilim-clomerce/ui/custom/app-shell/nav-tree";
import {
  TreeSelect,
  countTreeSelectMatches,
} from "@ayasofyazilim-clomerce/ui/custom/tree-select";

const [search, setSearch] = useState("");
const found =
  countTreeSelectMatches(returnReasons, search) +
  countTreeSelectMatches(refundReasons, search);
const results = found === 1 ? "1 result" : `${found} results`;

<Input
  type="search"
  aria-label="Search reasons"
  value={search}
  onChange={(event) => setSearch(event.target.value)}
/>
<p role="status" className="sr-only">
  {foldNavText(search.trim()) ? results : ""}
</p>
<div className="grid gap-4 md:grid-cols-2">
  <TreeSelect
    aria-label="Return reasons"
    nodes={returnReasons}
    search={search}
    showSearch={false}
    value={returns}
    onValueChange={setReturns}
  />
  <TreeSelect
    aria-label="Refund reasons"
    nodes={refundReasons}
    search={search}
    showSearch={false}
    value={refunds}
    onValueChange={setRefunds}
  />
</div>;
```

`countTreeSelectMatches` is exported from a client module, so call it in a client component: a server component can't call it.

Pass the text **without a delay**. With one, a person can already have tabbed into a tree when its rows go away, and the browser then drops the focus to the page. The same happens when the focused row disappears because `nodes` changed.

## Props

| Prop | Default | Purpose |
| --- | --- | --- |
| `nodes` | required | The tree: `{ id, label, description?, disabled?, children? }`. A node with `children` is a group |
| `value` | required | Ids of the chosen leaves |
| `onValueChange` | required | Called with the next list, only when it changes |
| `search`, `onSearchChange` | none | The search text, when the app holds it |
| `showSearch` | `true` | Draws the built-in search box |
| `searchPlaceholder` | `"Search..."` | The placeholder and the name of the box |
| `emptyText` | `"No results found."` | Shown when there is no leaf to show, also when `nodes` is empty |
| `defaultExpanded` | `false` | Groups open at first: all, none, or a list of ids |
| `showGroupCount` | `true` | "2 chosen" on a group; never shown for 0 |
| `renderLeaf` | none | `(leaf, state) => ReactNode`, replaces a leaf's label and description. All of it becomes the check box's name, so no links or buttons inside |
| `labels` | English | `chosen(count)` for a group, `results(count)` for the announcement. Any part of them |
| `disabled` | `false` | Nothing can be ticked or unticked; groups and the search still work |
| `id` | none | On the field, and the prefix of the test ids |
| `className` | none | Extra classes on the field |
| `aria-label`, `aria-labelledby`, `aria-describedby` | none | The field's name and description |
| `aria-invalid` | none | A red frame. Give the message through `aria-describedby` |

Test ids, with an `id`: `id` on the field, `${id}_search` on the box, `${id}_${nodeId}` on each check box and group button.

## Rules

- **Only leaves are chosen.** A group opens and closes, and its id never enters the value. A group without a leaf in it isn't shown.
- **What is out of sight stays.** A chosen leaf that is filtered out, in a closed group, or not in the tree at all stays in the value. So `value.length` can be higher than the ticks on the screen.
- **Order.** Ids keep their order, a new one goes last, and a repeated id in `value` is sent once at the next change.
- **Update `value` at once and save afterwards.** Each click starts from the current `value`: if the app waits for the server first, the second of two quick clicks undoes the first.
- **Ids are unique in the whole tree**, groups included. Repeated ids are not supported: React warns in development, and a search can leave stale rows on the screen.
- **A form reset doesn't change the value.** The app resets its own state.
- **Search** looks in labels and descriptions, without regard to case, accents or the Turkish dotted and dotless i. Matches keep the groups above them, and a matching group shows everything in it. All shown groups are open; clearing the search brings back the open and closed groups as they were.

### Disabled and chosen

A leaf is disabled when it or any group above it is. If it is chosen, it still shows as ticked and can be unticked, but not ticked again. The field doesn't know why it is disabled, so it says nothing; say it in your own words with `state.onlyUncheck`:

```tsx
<TreeSelect
  renderLeaf={(leaf, state) => (
    <>
      {leaf.label}
      {state.onlyUncheck && (
        <span className="text-muted-foreground">
          {" "}
          (no longer in use, can't be chosen again)
        </span>
      )}
    </>
  )}
  {...props}
/>
```

`state` is `{ checked, disabled, onlyUncheck }`. `disabled` means a click does nothing, so it is `false` for such a leaf until it is unticked. With `disabled` on the whole field, `disabled` is `true` and `onlyUncheck` is `false`.

## Keyboard

| Key | Does |
| --- | --- |
| Tab, Shift+Tab | The next or previous shown row |
| Space | Ticks or unticks a leaf; opens or closes a group |
| Enter | Opens or closes a group. On a leaf or in the search box, nothing: it doesn't submit the form |

These are check boxes under headings that open and close, not a tree widget, so there are no arrow keys. Every shown row is a tab stop, disabled leaves too: keep groups closed at first when the tree is long. The field has no skip link; add your own before it if the page needs one.

## Tall trees

- By default the page scrolls. That is the best choice on a phone.
- For a scroll area of its own, give a height: `className="max-h-96"`. The search box stays and the list scrolls. In Firefox the list is then a Tab stop itself, and a focused row can be cut off by a few pixels.
- Under a sticky page header, set `scroll-padding-top` on the page's scroll container (usually `html`) to the header's height, or the header can cover the focused row.

## Common mistakes

- Naming the field with `FormLabel` only. Use `aria-labelledby`.
- Hiding the search box and not announcing the result. The example above has the status line in it.
- Hardcoding English labels in a localized app. Pass `searchPlaceholder`, `emptyText` and `labels`.
