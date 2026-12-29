# Primitive labels

The primitives in `@ayasofyazilim-clomerce/ui/components/*` accept optional props for the English text they used to hardcode. Every default is today's exact English, so a consumer that passes none of them gets the same DOM.

## When to use

- The app is localized and a primitive would otherwise show or announce English ("Close", "Previous", "Toggle Sidebar").
- Pass translated strings from the consumer's own i18n layer. The library itself does no translation.

## Minimal example

```tsx
import { DialogContent } from "@ayasofyazilim-clomerce/ui/components/dialog";
import {
  PaginationNext,
  PaginationPrevious,
} from "@ayasofyazilim-clomerce/ui/components/pagination";

<DialogContent closeLabel={t("Close")}>...</DialogContent>;
<PaginationPrevious href="?page=1" label={t("Previous")} />;
<PaginationNext href="?page=3" label={t("Next")} />;
```

## Props

| Component | Prop | Default | Rendered as |
|---|---|---|---|
| `DialogContent` | `closeLabel` | `"Close"` | sr-only text of the close button |
| `SheetContent` | `closeLabel` | `"Close"` | sr-only text of the close button |
| `SidebarTrigger` | `label` | `"Toggle Sidebar"` | sr-only text |
| `SidebarRail` | `label` | `"Toggle Sidebar"` | aria-label and title |
| `CommandDialog` | `closeLabel` | `"Close"` | close button sr-only text |
| `CommandDialog` | `inputLabel` | its `title` | accessible name of the search input |
| `Sidebar` (mobile sheet) | `mobileTitle` | `"Sidebar"` | sr-only sheet title |
| `Sidebar` (mobile sheet) | `mobileDescription` | `"Displays the mobile sidebar."` | sr-only sheet description |
| `Pagination` | `label` | `"pagination"` | `aria-label` of the nav |
| `PaginationPrevious` | `label` | `"Previous"` shown, `"Go to previous page"` announced | visible text and `aria-label` |
| `PaginationNext` | `label` | `"Next"` shown, `"Go to next page"` announced | visible text and `aria-label` |
| `PaginationEllipsis` | `label` | `"More pages"` | sr-only text |
| `Breadcrumb` | `label` | `"breadcrumb"` | `aria-label` of the nav |
| `BreadcrumbEllipsis` | `label` | `"More"` | sr-only text |
| `Spinner` | `label` | `"Loading"` | `aria-label` of the status |
| `ResizableHandle` | `label` | `"Resize"` | `aria-label` of the separator (it had none before) |
| `PlaceAutocomplete` | `translations["PlaceAutocomplete.inputLabel"]` | `"Search for a place"` | `aria-label` of the input (it had none before) |
| `PlaceAutocomplete` | `translations["PlaceAutocomplete.loading"]` | `"Loading"` | `aria-label` of its spinner |
| `MapLayersControl` | `label` | `"Select layers"` | `aria-label` and title |
| `MapZoomControl` | `label` | `"Zoom controls"` | `aria-label` of the button group |
| `MapZoomControl` | `zoomInLabel`, `zoomOutLabel` | `"Zoom in"`, `"Zoom out"` | `aria-label` and title |
| `MapFullscreenControl` | `enterLabel`, `exitLabel` | `"Enter fullscreen"`, `"Exit fullscreen"` | `aria-label` and title |
| `MapLocateControl` | `startLabel`, `startTitle` | `"Start location tracking"`, `"Track location"` | `aria-label`, title while not tracking |
| `MapLocateControl` | `stopLabel`, `stopTitle` | `"Stop location tracking"`, `"Stop tracking"` | `aria-label`, title while tracking |
| `MapLocateControl` | `locatingLabel` | `"Locating..."` | `aria-label` and title while locating |
| `MapDrawMarker`, `MapDrawPolyline`, `MapDrawCircle`, `MapDrawRectangle`, `MapDrawPolygon` | `label` | `"Draw marker"`, `"Draw polyline"`, `"Draw circle"`, `"Draw rectangle"`, `"Draw polygon"` | `aria-label` and title |
| `MapDrawEdit` | `label` | `"Edit shapes"` | `aria-label` and title |
| `MapDrawDelete` | `label` | `"Remove shapes"` | `aria-label` and title |
| `MapDrawUndo` | `label`, `editLabel`, `deleteLabel` | `"Undo"`, `"Undo edit"`, `"Undo delete"` | `aria-label` and title: idle, while editing, while removing |
| `CarouselPrevious` | `label` | `"Previous slide"` | sr-only text |
| `CarouselNext` | `label` | `"Next slide"` | sr-only text |
| `Carousel` | `roleDescription` | `"carousel"` | `aria-roledescription` |
| `CarouselItem` | `roleDescription` | `"slide"` | `aria-roledescription` |
| `TourProvider` | `closeLabel` | `"Close"` | `aria-label` of the close button (it had none before) |

`CommandDialog` also takes `shouldFilter`, passed to cmdk's `Command`: with `false` it shows every item it is given, and the caller does the filtering.

`CommandDialog`'s `title` and `description` (defaults `"Command Palette"`, `"Search for a command to run..."`) are rendered sr-only inside the dialog: they name and describe it, and nothing of them is in the page while it is closed. Its search input is named by `inputLabel`, because cmdk labels the input itself and that label wins over an `aria-label` passed to `CommandInput`.

`PaginationPrevious` and `PaginationNext` name the link with their `label` when one is passed, so `label={t("Previous")}` translates both what is shown and what is announced. Without `label` they keep "Previous" / "Next" shown and "Go to previous page" / "Go to next page" announced.

On every component above, a passed `aria-label` still wins over the label prop.

`MapDrawUndo` used to be named from the internal mode (`"Undo null"` while idle, `"Undo marker"` while drawing); it is now `label` ("Undo") in those states.

`PlaceAutocomplete.inputLabel` and `PlaceAutocomplete.loading` are optional keys, so translation objects written before them still type-check. Without `inputLabel` the input is named by the `placeholder` translation.

### Text that is still fixed

- `MapDrawEdit` sets leaflet-draw's edit and remove tooltips ("Drag handles or markers to edit.", "Click on a shape to remove.") on `L.drawLocal` when it mounts. The other on-map drawing tooltips are leaflet-draw's own English `L.drawLocal` texts.
- The default tile layer's attribution (OpenStreetMap, CARTO) is a credit, not UI text.

## Common mistakes

- Passing `aria-label` to `PaginationPrevious` and `label` in a different language: the `aria-label` wins. Pass `label` alone.
- Passing a label to the wrong component: the Sidebar's mobile title is `mobileTitle` on `Sidebar`, not `label` on `SidebarTrigger`.
- Expecting the tour's `closeLabel` per step. It is a `TourProvider` prop and applies to every step.
