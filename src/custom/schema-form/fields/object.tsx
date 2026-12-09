import {
  buttonId,
  canExpand,
  descriptionId,
  getTemplate,
  getUiOptions,
  ObjectFieldTemplateProps,
  titleId,
} from "@rjsf/utils";
import { Fragment } from "react";

/**
 * Renders an object's title, description, optional-data control, properties
 * and - for an `additionalProperties` object - the add button, as RJSF's own
 * template does.
 *
 * The properties stay direct children (no wrapper per property), because a
 * `ui:classNames` such as "grid grid-cols-2" on the object lays them out. The
 * title, description and add button span the full row for the same reason.
 *
 * A row of a `useTableForArrayFields` array draws its properties alone: each
 * is a cell of the row, and anything else (RJSF titles every item, "rows-1")
 * would sit in the <tr> outside any cell, which a table row cannot hold.
 */
export const ObjectFieldTemplate = (props: ObjectFieldTemplateProps) => {
  const {
    title,
    description,
    properties,
    required,
    uiSchema,
    fieldPathId,
    schema,
    formData,
    optionalDataControl,
    onAddProperty,
    disabled,
    readonly,
    registry,
  } = props;
  // The same test FieldTemplate uses to draw this object's parts as cells.
  const isTableRow =
    Boolean(registry.formContext?.useTableForArrayFields) &&
    fieldPathId.path.some((part) => typeof part === "number");
  if (isTableRow)
    return (
      <>
        {properties.map((element, idx) => (
          <Fragment key={element.name + idx}>{element.content}</Fragment>
        ))}
      </>
    );
  const uiOptions = getUiOptions(uiSchema);
  const TitleFieldTemplate = getTemplate(
    "TitleFieldTemplate",
    registry,
    uiOptions
  );
  const DescriptionFieldTemplate = getTemplate(
    "DescriptionFieldTemplate",
    registry,
    uiOptions
  );
  const { AddButton } = registry.templates.ButtonTemplates;
  const showOptionalDataControlInTitle = !readonly && !disabled;
  const showTitle = Boolean(title) && uiOptions.label !== false;

  return (
    <>
      {(showTitle || description) && (
        <div className="col-span-full flex items-start gap-1">
          {showTitle && (
            <div className="flex-1">
              <TitleFieldTemplate
                id={titleId(fieldPathId)}
                title={title}
                required={required}
                schema={schema}
                uiSchema={uiSchema}
                registry={registry}
                optionalDataControl={
                  showOptionalDataControlInTitle
                    ? optionalDataControl
                    : undefined
                }
              />
            </div>
          )}
          {description && (
            <DescriptionFieldTemplate
              id={descriptionId(fieldPathId)}
              description={description}
              schema={schema}
              uiSchema={uiSchema}
              registry={registry}
            />
          )}
        </div>
      )}
      {(!showTitle || !showOptionalDataControlInTitle) &&
      optionalDataControl ? (
        <div className="col-span-full">{optionalDataControl}</div>
      ) : null}
      {properties.map((element, idx) => (
        <Fragment key={element.name + idx}>{element.content}</Fragment>
      ))}
      {canExpand(schema, uiSchema, formData) ? (
        <div className="col-span-full flex justify-end">
          <AddButton
            id={buttonId(fieldPathId, "add")}
            onClick={onAddProperty}
            disabled={disabled || readonly}
            className="rjsf-object-property-expand"
            uiSchema={uiSchema}
            registry={registry}
          />
        </div>
      ) : null}
    </>
  );
};
