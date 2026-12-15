import { Checkbox } from "@ayasofyazilim-clomerce/ui/components/checkbox";
import { Label } from "@ayasofyazilim-clomerce/ui/components/label";
import { Switch } from "@ayasofyazilim-clomerce/ui/components/switch";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import {
  ariaDescribedByIds,
  descriptionId,
  getTemplate,
  WidgetProps,
} from "@rjsf/utils";
import { ReactNode } from "react";

/**
 * Props shared by the switch and the checkbox. FieldTemplate leaves the label
 * of a boolean to the widget, so the widget also owns its description.
 * `readonly` locks the control like `disabled` (Radix has no read-only state).
 */
function controlProps(props: WidgetProps) {
  const {
    id,
    htmlName,
    onChange,
    onBlur,
    onFocus,
    value,
    disabled,
    readonly,
    autofocus,
    uiSchema,
    rawErrors = [],
  } = props;
  return {
    id,
    "data-testid": id,
    name: htmlName || id,
    checked: Boolean(value),
    onCheckedChange: (checked: boolean | "indeterminate") =>
      onChange(checked === true),
    onBlur: () => onBlur(id, value),
    onFocus: () => onFocus(id, value),
    disabled: disabled || readonly,
    autoFocus: autofocus,
    required: uiSchema?.["ui:required"] || props.required,
    "aria-invalid": rawErrors.length > 0 || undefined,
    "aria-describedby": ariaDescribedByIds(id),
  };
}

export const SwitchWidget = (props: WidgetProps) => (
  <BooleanWrapper widgetProps={props}>
    <Switch {...controlProps(props)} />
  </BooleanWrapper>
);

export const CheckboxWidget = (props: WidgetProps) => (
  <BooleanWrapper widgetProps={props}>
    <Checkbox {...controlProps(props)} />
  </BooleanWrapper>
);

function BooleanWrapper({
  children,
  widgetProps,
}: {
  children: ReactNode;
  widgetProps: WidgetProps;
}) {
  const { id, label, hideLabel, uiSchema, schema, options, registry } =
    widgetProps;
  const required = uiSchema?.["ui:required"] || widgetProps.required;
  // `ui:label: false` arrives as hideLabel; `uiSchema.displayLabel` is the
  // non-standard key this widget used to read, kept for existing callers.
  const showLabel = !hideLabel && uiSchema?.displayLabel !== false;
  const description =
    (options.description as string | undefined) ?? schema.description;
  const DescriptionFieldTemplate = getTemplate(
    "DescriptionFieldTemplate",
    registry,
    options
  );
  return (
    <div
      data-wrapper="boolean"
      className={cn(
        "flex items-center gap-2 h-9 px-2 border bg-field dark:bg-input/30 rounded-md shadow-xs",
        { "border-destructive": (widgetProps.rawErrors ?? []).length > 0 }
      )}
    >
      {children}
      {showLabel && (
        <Label id={id} htmlFor={id} className="w-full gap-0">
          {label}
          {required && <span className="text-destructive">*</span>}
          {description ? (
            <DescriptionFieldTemplate
              id={descriptionId(id)}
              description={description}
              schema={schema}
              uiSchema={uiSchema}
              registry={registry}
            />
          ) : null}
        </Label>
      )}
    </div>
  );
}
