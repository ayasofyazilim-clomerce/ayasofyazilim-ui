/**
 * React Native theme for @rjsf/core 6.11: every template and every default
 * widget name is replaced, so nothing in a form can fall back to RJSF's HTML.
 *
 * Styling: NativeWind classes with the shadcn / React Native Reusables token
 * names (`bg-background`, `border-input`, `text-destructive`, …), so a form
 * takes the app's theme, light and dark. The app's `tailwind.config.js` must
 * list this package in `content` (see the package README).
 *
 * Text: every button and label goes through RJSF's `translateString`, so an
 * app passes its own translations with the Form's `translateString` prop;
 * the defaults are RJSF's English strings.
 *
 * Test ids (used by the conformance runner, harmless in apps): `<id>` on the
 * control or the option group, `<id>_label`, `<id>__error`, `<id>-<n>` per
 * option, `<id>__add`, `<itemId>__remove`, "submit", "grid-row" / "grid-col".
 */
import { withTheme } from "@rjsf/core";
import {
  ADDITIONAL_PROPERTY_FLAG,
  canExpand,
  enumOptionsIsSelected,
  getSubmitButtonOptions,
  getTemplate,
  getUiOptions,
  TranslatableString,
  type ArrayFieldItemTemplateProps,
  type ArrayFieldTemplateProps,
  type FieldTemplateProps,
  type ObjectFieldTemplateProps,
  type Registry,
  type WidgetProps,
} from "@rjsf/utils";
import { forwardRef, Fragment, type ReactNode } from "react";
import { Pressable, Switch, Text, TextInput, View } from "react-native";

/** What the native submit button needs from the Form (set by NativeSchemaForm). */
export interface NativeFormContext {
  submit?: () => void;
}

function Button(props: {
  title: string;
  onPress?: () => void;
  disabled?: boolean;
  testID?: string;
  variant?: "default" | "outline";
}) {
  const outline = props.variant === "outline";
  return (
    <Pressable
      testID={props.testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(props.disabled) }}
      onPress={props.onPress}
      disabled={props.disabled}
      className={
        (outline
          ? "border border-input bg-background"
          : "bg-primary") +
        " items-center rounded-md px-4 py-2.5" +
        (props.disabled ? " opacity-50" : "")
      }
    >
      <Text
        className={
          (outline ? "text-foreground" : "text-primary-foreground") +
          " text-sm font-medium"
        }
      >
        {props.title}
      </Text>
    </Pressable>
  );
}

const FormView = forwardRef<View, { children?: ReactNode }>(
  function FormView({ children }, ref) {
    return (
      <View ref={ref} className="gap-4">
        {children}
      </View>
    );
  }
);

/** Buttons call RJSF handlers that expect an event; there is none on native. */
const standInEvent = () => ({ preventDefault() {}, stopPropagation() {} });

// ---------- templates ----------

function FieldTemplate(props: FieldTemplateProps) {
  const {
    id,
    label,
    required,
    displayLabel,
    rawErrors = [],
    rawDescription,
    rawHelp,
    hidden,
    hideError,
    children,
    schema,
    registry,
    uiSchema,
  } = props;
  if (hidden) return null;
  const WrapIfAdditional = getTemplate(
    "WrapIfAdditionalTemplate",
    registry,
    getUiOptions(uiSchema)
  );
  const showErrors = !hideError && rawErrors.length > 0;
  const body = (
    <View className="gap-1.5">
      {displayLabel && label && schema.type !== "boolean" ? (
        <Text
          testID={`${id}_label`}
          className="text-sm font-medium text-foreground"
        >
          {label}
          {required ? " *" : ""}
        </Text>
      ) : null}
      {children}
      {displayLabel && rawDescription ? (
        <Text className="text-xs text-muted-foreground">{rawDescription}</Text>
      ) : null}
      {showErrors ? (
        <Text testID={`${id}__error`} className="text-xs text-destructive">
          {rawErrors.join("\n")}
        </Text>
      ) : null}
      {rawHelp ? (
        <Text className="text-xs text-muted-foreground">{rawHelp}</Text>
      ) : null}
    </View>
  );
  return ADDITIONAL_PROPERTY_FLAG in schema ? (
    <WrapIfAdditional {...props}>{body}</WrapIfAdditional>
  ) : (
    body
  );
}

function ObjectFieldTemplate(props: ObjectFieldTemplateProps) {
  const { title, description, properties, schema, uiSchema, formData, registry } =
    props;
  const { AddButton } = registry.templates.ButtonTemplates;
  return (
    <View className="gap-4">
      {title ? (
        <Text className="text-base font-semibold text-foreground">{title}</Text>
      ) : null}
      {description ? (
        <Text className="text-xs text-muted-foreground">{description}</Text>
      ) : null}
      {properties.map((p) => (
        <Fragment key={p.name}>{p.content}</Fragment>
      ))}
      {canExpand(schema, uiSchema, formData) ? (
        <AddButton
          id={`${props.fieldPathId.$id}__add`}
          onClick={props.onAddProperty as never}
          uiSchema={uiSchema}
          registry={registry}
        />
      ) : null}
    </View>
  );
}

function ArrayFieldTemplate(props: ArrayFieldTemplateProps) {
  const { title, items, canAdd, onAddClick, uiSchema, registry, fieldPathId } =
    props;
  const { AddButton } = registry.templates.ButtonTemplates;
  return (
    <View className="gap-3">
      {title ? (
        <Text className="text-base font-semibold text-foreground">{title}</Text>
      ) : null}
      {items}
      {canAdd ? (
        <AddButton
          id={`${fieldPathId.$id}__add`}
          onClick={onAddClick as never}
          uiSchema={uiSchema}
          registry={registry}
        />
      ) : null}
    </View>
  );
}

function ArrayFieldItemTemplate(props: ArrayFieldItemTemplateProps) {
  const { children, hasToolbar, buttonsProps, registry } = props;
  const { RemoveButton } = registry.templates.ButtonTemplates;
  return (
    <View className="gap-2 rounded-lg border border-border p-3">
      {children}
      {hasToolbar && buttonsProps.hasRemove ? (
        <RemoveButton
          id={`${buttonsProps.fieldPathId.$id}__remove`}
          onClick={buttonsProps.onRemoveItem as never}
          disabled={buttonsProps.disabled || buttonsProps.readonly}
          registry={registry}
        />
      ) : null}
    </View>
  );
}

const Nothing = () => null;

function textTemplate(kind: "title" | "description") {
  return function TextTemplate({
    title,
    description,
  }: {
    title?: string;
    description?: ReactNode;
  }) {
    const value =
      title ?? (typeof description === "string" ? description : undefined);
    if (!value) return null;
    return (
      <Text
        className={
          kind === "title"
            ? "text-sm font-medium text-foreground"
            : "text-xs text-muted-foreground"
        }
      >
        {value}
      </Text>
    );
  };
}

function iconButton(text: TranslatableString) {
  return function NativeIconButton(props: {
    id?: string;
    onClick?: (e: unknown) => void;
    disabled?: boolean;
    registry: Registry;
  }) {
    return (
      <Button
        testID={props.id}
        variant="outline"
        title={props.registry.translateString(text)}
        disabled={props.disabled}
        onPress={() => props.onClick?.(standInEvent())}
      />
    );
  };
}

// No <form> to submit: the button calls the Form's submit handler, which
// NativeSchemaForm hands over through formContext.submit.
function SubmitButton(props: {
  uiSchema?: Record<string, unknown>;
  registry: Registry;
}) {
  const { norender, submitText } = getSubmitButtonOptions(
    props.uiSchema as never
  );
  if (norender) return null;
  const context = props.registry.formContext as NativeFormContext | undefined;
  return (
    <Button
      testID="submit"
      title={submitText ?? ""} // RJSF defaults submitText to "Submit"
      onPress={() => context?.submit?.()}
    />
  );
}

function GridTemplate({
  children,
  column,
}: {
  children?: ReactNode;
  column?: boolean;
}) {
  return column ? (
    <View testID="grid-col" className="flex-1 gap-3">
      {children}
    </View>
  ) : (
    <View testID="grid-row" className="flex-row gap-3">
      {children}
    </View>
  );
}

function UnsupportedFieldTemplate(props: { reason?: string; registry: Registry }) {
  return (
    <Text className="text-xs text-destructive">
      {props.registry.translateString(
        TranslatableString.UnsupportedFieldWithReason,
        [props.reason ?? ""]
      )}
    </Text>
  );
}

function WrapIfAdditionalTemplate(props: {
  children?: ReactNode;
  label?: string;
  registry: Registry;
}) {
  return (
    <View className="gap-1">
      <Text className="text-xs text-muted-foreground">
        {props.registry.translateString(TranslatableString.KeyLabel, [
          props.label ?? "",
        ])}
      </Text>
      {props.children}
    </View>
  );
}

function MultiSchemaFieldTemplate(props: {
  selector: ReactNode;
  optionSchemaField: ReactNode;
}) {
  return (
    <View className="gap-2">
      {props.selector}
      {props.optionSchemaField}
    </View>
  );
}

export const templates = {
  FieldTemplate,
  ObjectFieldTemplate,
  ArrayFieldTemplate,
  ArrayFieldItemTemplate,
  ArrayFieldTitleTemplate: textTemplate("title"),
  ArrayFieldDescriptionTemplate: textTemplate("description"),
  ArrayFieldItemButtonsTemplate: Nothing,
  BaseInputTemplate: TextWidget,
  DescriptionFieldTemplate: textTemplate("description"),
  TitleFieldTemplate: textTemplate("title"),
  ErrorListTemplate: Nothing,
  FieldErrorTemplate: Nothing, // FieldTemplate shows the errors
  FieldHelpTemplate: Nothing, // FieldTemplate shows the help
  FallbackFieldTemplate: Nothing,
  GridTemplate,
  MultiSchemaFieldTemplate,
  OptionalDataControlsTemplate: Nothing,
  UnsupportedFieldTemplate,
  WrapIfAdditionalTemplate,
  CyclicSchemaExpandTemplate: Nothing,
  ButtonTemplates: {
    SubmitButton,
    AddButton: iconButton(TranslatableString.AddItemButton),
    CopyButton: iconButton(TranslatableString.CopyButton),
    MoveDownButton: iconButton(TranslatableString.MoveDownButton),
    MoveUpButton: iconButton(TranslatableString.MoveUpButton),
    RemoveButton: iconButton(TranslatableString.RemoveButton),
    ClearButton: iconButton(TranslatableString.ClearButton),
  },
};

// ---------- widgets ----------

function TextWidget(props: WidgetProps) {
  const {
    id,
    value,
    onChange,
    onBlur,
    onFocus,
    disabled,
    readonly,
    placeholder,
    options,
    schema,
    rawErrors = [],
  } = props;
  const numeric = schema.type === "number" || schema.type === "integer";
  const multiline = options.widget === "textarea";
  return (
    <TextInput
      testID={id}
      className={
        "rounded-md border bg-background px-3 py-2 text-base text-foreground" +
        (rawErrors.length > 0 ? " border-destructive" : " border-input") +
        (disabled || readonly ? " opacity-50" : "") +
        (multiline ? " min-h-20" : "")
      }
      placeholderClassName="text-muted-foreground"
      value={value === undefined || value === null ? "" : String(value)}
      placeholder={placeholder || undefined}
      editable={!disabled && !readonly}
      multiline={multiline}
      textAlignVertical={multiline ? "top" : undefined}
      keyboardType={
        numeric
          ? "numeric"
          : options.inputType === "email"
            ? "email-address"
            : options.inputType === "url"
              ? "url"
              : options.inputType === "tel"
                ? "phone-pad"
                : "default"
      }
      autoCapitalize={
        options.inputType === "email" || options.inputType === "url"
          ? "none"
          : undefined
      }
      secureTextEntry={options.inputType === "password"}
      onChangeText={(text) => onChange(text === "" ? options.emptyValue : text)}
      onBlur={() => onBlur(id, value)}
      onFocus={() => onFocus(id, value)}
    />
  );
}

function ChoiceWidget(props: WidgetProps & { multipleChoice?: boolean }) {
  const { id, value, onChange, options, disabled, readonly } = props;
  const multiple = props.multipleChoice ?? props.multiple;
  const enumOptions = (options.enumOptions ?? []) as {
    value: unknown;
    label: string;
  }[];
  const enumDisabled = (options.enumDisabled ?? []) as unknown[];
  return (
    <View testID={id} className="flex-row flex-wrap gap-2">
      {enumOptions.map((opt, index) => {
        const selected = multiple
          ? Array.isArray(value) && value.includes(opt.value)
          : enumOptionsIsSelected(opt.value, value);
        const optionDisabled =
          disabled || readonly || enumDisabled.includes(opt.value);
        return (
          <Pressable
            key={String(opt.value)}
            testID={`${id}-${index}`}
            accessibilityRole={multiple ? "checkbox" : "radio"}
            accessibilityState={{ selected, disabled: optionDisabled }}
            disabled={optionDisabled}
            onPress={() => {
              if (!multiple) return onChange(opt.value);
              const current = Array.isArray(value) ? value : [];
              onChange(
                selected
                  ? current.filter((v) => v !== opt.value)
                  : [...current, opt.value]
              );
            }}
            className={
              "rounded-full border px-3 py-1.5" +
              (selected
                ? " border-primary bg-primary"
                : " border-input bg-background") +
              (optionDisabled ? " opacity-40" : "")
            }
          >
            <Text
              className={
                selected
                  ? "text-sm text-primary-foreground"
                  : "text-sm text-foreground"
              }
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function BooleanWidget(props: WidgetProps) {
  const { id, value, onChange, label, hideLabel, disabled, readonly, required } =
    props;
  return (
    <View className="flex-row items-center gap-2">
      <Switch
        testID={id}
        value={Boolean(value)}
        disabled={disabled || readonly}
        onValueChange={onChange}
      />
      {hideLabel ? null : (
        <Text testID={`${id}_label`} className="text-sm text-foreground">
          {label}
          {required ? " *" : ""}
        </Text>
      )}
    </View>
  );
}

function UnsupportedWidget(props: WidgetProps) {
  return (
    <Text className="text-xs text-destructive">
      {props.registry.translateString(TranslatableString.UnsupportedFieldWithId, [
        props.id,
      ])}
    </Text>
  );
}

function withOptions(extra: Record<string, unknown>) {
  return function OptionsWidget(p: WidgetProps) {
    return <TextWidget {...p} options={{ ...p.options, ...extra }} />;
  };
}

export const widgets = {
  // RJSF's default names
  TextWidget,
  TextareaWidget: withOptions({ widget: "textarea" }),
  EmailWidget: withOptions({ inputType: "email" }),
  PasswordWidget: withOptions({ inputType: "password" }),
  URLWidget: withOptions({ inputType: "url" }),
  UpDownWidget: TextWidget,
  DateWidget: TextWidget, // typed YYYY-MM-DD until the date picker (step 3c)
  DateTimeWidget: TextWidget,
  TimeWidget: TextWidget,
  SelectWidget: ChoiceWidget,
  RadioWidget: ChoiceWidget,
  CheckboxesWidget: (p: WidgetProps) => <ChoiceWidget {...p} multipleChoice />,
  CheckboxWidget: BooleanWidget,
  HiddenWidget: Nothing,
  AltDateWidget: UnsupportedWidget,
  AltDateTimeWidget: UnsupportedWidget,
  ColorWidget: UnsupportedWidget,
  FileWidget: UnsupportedWidget,
  RangeWidget: UnsupportedWidget,
  RatingWidget: UnsupportedWidget,
  // portable names RJSF does not know, which SchemaForm registers on the web
  switch: BooleanWidget,
  url: withOptions({ inputType: "url" }),
  phone: withOptions({ inputType: "tel" }),
};

/**
 * RJSF's Form with the native theme. The outer <form> is replaced through
 * `_internalFormWrapper` (`tagName` is a Form prop, not a theme prop).
 */
export const NativeForm = withTheme({
  templates: templates as never,
  widgets,
  _internalFormWrapper: FormView as never,
});
