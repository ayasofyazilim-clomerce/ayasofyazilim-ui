import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import {
  Table,
  TableBody,
  TableCaption,
  TableHead,
  TableHeader,
  TableRow,
} from "@ayasofyazilim-clomerce/ui/components/table";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import {
  ArrayFieldTemplateProps,
  buttonId,
  FormContextType,
  GenericObjectType,
  getTemplate,
  getUiOptions,
  orderProperties,
  Registry,
  resolveUiSchema,
  RJSFSchema,
  StrictRJSFSchema,
  TranslatableString,
  UiSchema,
} from "@rjsf/utils";
import { PlusCircle } from "lucide-react";
import { type RowClassName, RowClassNameContext } from "./row-class-name";

/**
 * The accessible names of a table-mode array's icon-only buttons, set with
 * the array's `ui:options.labels`. Each falls back to the form's
 * `translateString` (RJSF's English); `actions`, the row menu trigger, has no
 * RJSF string and defaults to "Row actions".
 */
export type TableArrayLabels = {
  add?: string;
  actions?: string;
  copy?: string;
  moveUp?: string;
  moveDown?: string;
  remove?: string;
};

export function tableArrayLabels<
  T = unknown,
  S extends StrictRJSFSchema = RJSFSchema,
  F extends FormContextType = GenericObjectType,
>(
  uiSchema: UiSchema<T, S, F> | undefined,
  registry: Registry<T, S, F>
): Required<TableArrayLabels> {
  const labels = getUiOptions(uiSchema).labels as TableArrayLabels | undefined;
  const t = registry.translateString;
  return {
    add: labels?.add ?? t(TranslatableString.AddItemButton),
    actions: labels?.actions ?? "Row actions",
    copy: labels?.copy ?? t(TranslatableString.CopyButton),
    moveUp: labels?.moveUp ?? t(TranslatableString.MoveUpButton),
    moveDown: labels?.moveDown ?? t(TranslatableString.MoveDownButton),
    remove: labels?.remove ?? t(TranslatableString.RemoveButton),
  };
}

export function ArrayFieldTemplate(props: ArrayFieldTemplateProps) {
  const {
    canAdd,
    disabled,
    fieldPathId,
    formData,
    uiSchema,
    items,
    optionalDataControl,
    onAddClick,
    readonly,
    registry,
    required,
    schema,
    title,
  } = props;
  const uiOptions = getUiOptions(uiSchema);
  const ArrayFieldDescriptionTemplate = getTemplate(
    "ArrayFieldDescriptionTemplate",
    registry,
    uiOptions
  );
  const ArrayFieldTitleTemplate = getTemplate(
    "ArrayFieldTitleTemplate",
    registry,
    uiOptions
  );
  const showOptionalDataControlInTitle = !readonly && !disabled;
  const rowClassName = uiOptions.rowClassName as RowClassName | undefined;
  const rows: unknown[] = Array.isArray(formData) ? formData : [];
  const columns = tableColumns(schema, uiSchema, registry);

  return (
    <div className="border rounded-md overflow-hidden">
      <Table key={`array-item-list-${fieldPathId.$id}`} className="caption-top">
        {!showOptionalDataControlInTitle ? optionalDataControl : undefined}
        <TableCaption className="border-b mt-0  [&_h5]:font-medium [&_h5]:text-foreground **:data-[slot=separator]:hidden">
          <ArrayFieldTitleTemplate
            fieldPathId={fieldPathId}
            title={uiOptions.title || title}
            schema={schema}
            uiSchema={uiSchema}
            required={required}
            registry={registry}
            optionalDataControl={
              showOptionalDataControlInTitle ? optionalDataControl : undefined
            }
          />
          <ArrayFieldDescriptionTemplate
            fieldPathId={fieldPathId}
            description={uiOptions.description || schema.description}
            schema={schema}
            uiSchema={uiSchema}
            registry={registry}
          />
        </TableCaption>
        <TableHeader>
          <TableRow className="divide-x">
            {columns.map(({ key, title }) => (
              <TableHead
                key={key}
                className={cn("h-9", !canAdd && "nth-last-2:border-0!")}
              >
                {title}
              </TableHead>
            ))}
            <TableHead className={cn("p-0 size-9")}>
              {canAdd && (
                <Button
                  id={buttonId(fieldPathId, "add")}
                  onClick={onAddClick}
                  disabled={disabled || readonly}
                  className="rounded-none h-full"
                  variant="ghost"
                  aria-label={tableArrayLabels(uiSchema, registry).add}
                >
                  <PlusCircle className="size-4" />
                </Button>
              )}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className="[&_tr:last-child>td]:rounded-md">
          <RowClassNameContext.Provider
            value={
              rowClassName
                ? (index) => rowClassName(rows[index], index)
                : undefined
            }
          >
            {items}
          </RowClassNameContext.Provider>
        </TableBody>
      </Table>
    </div>
  );
}

/**
 * The header columns, in the order RJSF renders the item's cells: `$ref`
 * items resolved, `ui:order` applied, hidden fields (which render no cell)
 * left out, and each heading from `ui:title`, then the schema `title`, then
 * the key.
 */
function tableColumns(
  schema: ArrayFieldTemplateProps["schema"],
  uiSchema: ArrayFieldTemplateProps["uiSchema"],
  registry: ArrayFieldTemplateProps["registry"]
): { key: string; title: string }[] {
  const rawItems = schema.items;
  if (!rawItems || typeof rawItems !== "object" || Array.isArray(rawItems)) {
    return [];
  }
  const itemSchema = registry.schemaUtils.retrieveSchema(
    rawItems as RJSFSchema
  );
  const properties = (itemSchema.properties ?? {}) as Record<
    string,
    RJSFSchema
  >;
  // A row's SchemaField merges in `ui:definitions` for a `$ref` item, which
  // can set the row's `ui:order` and its parts' ui options.
  const itemsUiSchema: UiSchema = resolveUiSchema(
    itemSchema,
    (typeof uiSchema?.items === "function" ? undefined : uiSchema?.items) as
      | UiSchema
      | undefined,
    registry
  );
  const order = getUiOptions(itemsUiSchema).order as string[] | undefined;
  return orderProperties(Object.keys(properties), order).flatMap((key) => {
    const rawProperty: RJSFSchema = properties[key] ?? {};
    // A boolean property schema (`true`) draws nothing, like an empty one.
    const propertySchema: RJSFSchema =
      typeof rawProperty === "object"
        ? registry.schemaUtils.retrieveSchema(rawProperty)
        : {};
    // As SchemaField reads them: `ui:definitions` merged in for a `$ref`,
    // over `ui:globalOptions`.
    const uiOptions = getUiOptions(
      resolveUiSchema(
        rawProperty,
        itemsUiSchema?.[key] as UiSchema | undefined,
        registry
      ),
      registry.globalUiOptions
    );
    if (drawsNoCell(propertySchema, uiOptions)) return [];
    const title =
      (uiOptions.title as string | undefined) || propertySchema.title || key;
    return [{ key, title }];
  });
}

/**
 * Whether RJSF's `SchemaField` (@rjsf/core 6.11) draws nothing for a
 * property, so the header must leave its column out: an empty schema,
 * `ui:widget: "hidden"`, or a `deprecated: true` schema whose
 * `deprecatedHandling` (the field's ui options over `ui:globalOptions`,
 * "label" by default) is "hide".
 */
function drawsNoCell(
  propertySchema: RJSFSchema,
  uiOptions: ReturnType<typeof getUiOptions>
): boolean {
  if (Object.keys(propertySchema).length === 0) return true;
  const deprecatedHandling = propertySchema.deprecated
    ? (uiOptions.deprecatedHandling ?? "label")
    : undefined;
  return uiOptions.widget === "hidden" || deprecatedHandling === "hide";
}
