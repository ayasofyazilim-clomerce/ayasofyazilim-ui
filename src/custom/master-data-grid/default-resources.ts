import type { MasterDataGridResources } from "./types";

/**
 * The English text MasterDataGrid shows for every resource key it reads. A grid
 * rendered without `t` (and without a MasterDataGridResourcesProvider) uses
 * these; when `t` is given, each key it defines wins over the default here, key
 * by key. `getTranslations` (utils/translation-utils) applies the fallback, so
 * a new resource read anywhere in the grid gets its default by adding the key
 * to this table and reading it through `getTranslations`.
 *
 * Besides the keys MasterDataGridResources requires, it holds the dynamic keys
 * the grid builds at run time (`filter.operator.<op>`, `toolbar.export.<format>`)
 * and optional keys (`filter.invalidValue`, `filter.dateRangeIncomplete`,
 * `filter.dateRangeReversed`, the accessible names
 * `column.selectGroup`, `filter.removeAppliedFilter`, `filter.removeFilter`, `filter.removeValue`,
 * `table.noGroupValue` and `toolbar.searchLabel`), which apps may define in their resources too.
 *
 * Two lookups deliberately do not fall back to this table:
 * - `column.<columnId>` labels (getColumnName): a column whose id matches a
 *   static key such as `edit` keeps its own header.
 * - `pagination.totalItems` in the row count: without the app's label the count
 *   stays bare, so a translated grid never mixes in an English "Total".
 */
export const DEFAULT_MASTER_DATA_GRID_RESOURCES: Readonly<MasterDataGridResources> =
  Object.freeze({
    "cell.boolean.no": "No",
    "cell.boolean.yes": "Yes",
    "column.actions": "Actions",
    "column.cancel": "Cancel",
    "column.edit": "Edit",
    "column.filter": "Filter",
    "column.hide": "Hide",
    "column.openMenu": "Open menu",
    "column.pinLeft": "Pin to left",
    "column.pinRight": "Pin to right",
    "column.resetSize": "Reset size",
    "column.save": "Save",
    "column.selectAll": "Select all",
    "column.selectGroup": "Select group {group}",
    "column.selectRow": "Select row",
    "column.sortAsc": "Sort ascending",
    "column.sortDesc": "Sort descending",
    "column.unpin": "Unpin",
    "filter.addFilter": "Add filter",
    "filter.and": "and",
    "filter.apply": "Apply",
    "filter.clear": "Clear",
    "filter.clearFilter": "Clear filter",
    "filter.dateRangeIncomplete": "Enter both dates.",
    "filter.dateRangeReversed": "The end date is before the start date.",
    "filter.false": "No",
    "filter.invalidValue": "Invalid value",
    "filter.max": "Max",
    "filter.min": "Min",
    "filter.operator.after": "After",
    "filter.operator.before": "Before",
    "filter.operator.between": "Between",
    "filter.operator.contains": "Contains",
    "filter.operator.endsWith": "Ends with",
    "filter.operator.equals": "Equals",
    "filter.operator.greaterThan": "Greater than",
    "filter.operator.greaterThanOrEqual": "Greater than or equal to",
    "filter.operator.inList": "In list",
    "filter.operator.inRange": "In range",
    "filter.operator.isEmpty": "Is empty",
    "filter.operator.isNotEmpty": "Is not empty",
    "filter.operator.lessThan": "Less than",
    "filter.operator.lessThanOrEqual": "Less than or equal to",
    "filter.operator.notContains": "Does not contain",
    "filter.operator.notEquals": "Does not equal",
    "filter.operator.notInList": "Not in list",
    "filter.operator.startsWith": "Starts with",
    "filter.removeAppliedFilter": "Remove filter: {filter}",
    "filter.removeFilter": "Remove filter",
    "filter.removeValue": "Remove {value}",
    "filter.resetFilters": "Reset filters",
    "filter.selectColumn": "Select column",
    "filter.title": "Filters",
    "filter.to": "to",
    "filter.true": "Yes",
    "filter.value": "Value",
    "filter.where": "Where",
    "pagination.firstPage": "Go to first page",
    "pagination.lastPage": "Go to last page",
    "pagination.nextPage": "Go to next page",
    "pagination.of": "of",
    "pagination.page": "Page",
    "pagination.previousPage": "Go to previous page",
    "pagination.rowsPerPage": "Rows per page",
    "pagination.rowsSelected": "row(s) selected",
    "pagination.totalItems": "Total",
    "table.noGroupValue": "No value",
    "table.noResults": "No results.",
    "toolbar.actions": "Actions",
    "toolbar.columns": "Columns",
    "toolbar.export": "Export",
    "toolbar.export.csv": "CSV",
    "toolbar.export.excel": "Excel",
    "toolbar.export.json": "JSON",
    "toolbar.filters": "Filters",
    "toolbar.refresh": "Refresh",
    "toolbar.reset": "Reset",
    "toolbar.search": "Search...",
    "toolbar.searchLabel": "Search",
    "toolbar.selected": "selected",
    "validation.dateAdjusted":
      "{typed} is not a date, so it was changed to {date}. Check it and save again.",
    "validation.dateImpossible": "{typed} is not a date. Enter another day.",
    "validation.dateIncomplete": "Enter the whole date.",
    "validation.dateTimeIncomplete": "Enter the whole date and time.",
    "validation.invalidBoolean": "Must be true or false",
    "validation.invalidEmail": "Must be a valid email address",
    "validation.invalidEnum": "Invalid value",
    "validation.invalidInteger": "Must be a valid integer",
    "validation.invalidNumber": "Must be a valid number",
    "validation.invalidString": "Must be text",
    "validation.invalidUrl": "Must be a valid URL",
    "validation.invalidUuid": "Must be a valid UUID",
    "validation.maxLength": "Must be at most {max} characters",
    "validation.maxValue": "Must be at most {max}",
    "validation.minLength": "Must be at least {min} characters",
    "validation.minValue": "Must be at least {min}",
    "validation.mustBeInteger": "Must be an integer",
  });
