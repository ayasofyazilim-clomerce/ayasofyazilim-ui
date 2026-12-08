/**
 * React Native theme for @rjsf/core 6.11: every template and every default
 * widget name is replaced, so nothing in a form can fall back to RJSF's HTML.
 *
 * Styling: React Native Reusables' components (./primitives, on
 * `@rn-primitives/*`) with NativeWind classes and the shadcn / Reusables token
 * names (`bg-background`, `border-input`, `text-muted-foreground`, …), so a
 * form takes the app's theme, light and dark. The app's `tailwind.config.js`
 * must list this package in `content` (see the package README).
 *
 * Layout: the form is a plain View with no scroll view or keyboard handling
 * of its own, so an app wraps it in its own ScrollView or
 * react-native-keyboard-controller's KeyboardAwareScrollView.
 *
 * Text: every button and label goes through RJSF's `translateString`, so an
 * app passes its own translations with the Form's `translateString` prop;
 * the defaults are RJSF's English strings.
 *
 * Test ids (used by the conformance runner, harmless in apps): `<id>` on the
 * control or the option group, `<id>_label`, `<id>__error`, `<id>-<n>` per
 * option, `<id>__add`, `<itemId>__remove` / `__moveUp` / `__moveDown` /
 * `__copy`, "submit", "error-list", "grid-row" / "grid-col".
 */
import { withTheme } from "@rjsf/core";
import {
  ADDITIONAL_PROPERTY_FLAG,
  buttonId,
  canExpand,
  enumOptionsIsSelected,
  getSubmitButtonOptions,
  getTemplate,
  getUiOptions,
  TranslatableString,
  type ArrayFieldItemButtonsTemplateProps,
  type ArrayFieldItemTemplateProps,
  type ArrayFieldTemplateProps,
  type ErrorListProps,
  type FieldTemplateProps,
  type ObjectFieldTemplateProps,
  type Registry,
  type WidgetProps,
} from "@rjsf/utils";
import { forwardRef, Fragment, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { Button } from "./primitives/button";
import { Input, Textarea } from "./primitives/input";
import { Label } from "./primitives/label";
import { Switch } from "./primitives/switch";
import { Text } from "./primitives/text";

/** What the native submit button needs from the Form (set by NativeSchemaForm). */
export interface NativeFormContext {
  submit?: () => void;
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

/**
 * Buttons call RJSF handlers that expect a DOM event; there is none on
 * native. The reorder handler also blurs `currentTarget`.
 */
const standInEvent = () => ({
  preventDefault() {},
  stopPropagation() {},
  currentTarget: { blur() {} },
});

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
    <View className="gap-2">
      {displayLabel && label && schema.type !== "boolean" ? (
        // nativeID: the control names itself after it (aria-labelledby)
        <Label testID={`${id}_label`} nativeID={`${id}_label`}>
          {label}
          {required ? " *" : ""}
        </Label>
      ) : null}
      {children}
      {displayLabel && rawDescription ? (
        <Text variant="muted">{rawDescription}</Text>
      ) : null}
      {showErrors ? (
        <Text
          testID={`${id}__error`}
          role="alert"
          className="text-sm text-destructive"
        >
          {rawErrors.join("\n")}
        </Text>
      ) : null}
      {rawHelp ? <Text variant="muted">{rawHelp}</Text> : null}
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
        <Text variant="large">{title}</Text>
      ) : null}
      {description ? (
        <Text variant="muted">{description}</Text>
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
        <Text variant="large">{title}</Text>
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
  const { children, hasToolbar, buttonsProps, registry, uiSchema } = props;
  const ButtonsTemplate = getTemplate(
    "ArrayFieldItemButtonsTemplate",
    registry,
    getUiOptions(uiSchema)
  );
  return (
    <View className="gap-3 rounded-lg border border-border p-3">
      {children}
      {hasToolbar ? (
        <View className="flex-row flex-wrap justify-end gap-2">
          <ButtonsTemplate {...buttonsProps} />
        </View>
      ) : null}
    </View>
  );
}

/** RJSF's item toolbar (move up / down, copy, remove) with native buttons. */
function ArrayFieldItemButtonsTemplate(props: ArrayFieldItemButtonsTemplateProps) {
  const {
    disabled,
    readonly,
    hasCopy,
    hasMoveDown,
    hasMoveUp,
    hasRemove,
    fieldPathId,
    onCopyItem,
    onMoveDownItem,
    onMoveUpItem,
    onRemoveItem,
    registry,
    uiSchema,
  } = props;
  const { CopyButton, MoveDownButton, MoveUpButton, RemoveButton } =
    registry.templates.ButtonTemplates;
  const locked = disabled || readonly;
  return (
    <>
      {hasMoveUp || hasMoveDown ? (
        <>
          <MoveUpButton
            id={buttonId(fieldPathId, "moveUp")}
            disabled={locked || !hasMoveUp}
            onClick={onMoveUpItem as never}
            uiSchema={uiSchema}
            registry={registry}
          />
          <MoveDownButton
            id={buttonId(fieldPathId, "moveDown")}
            disabled={locked || !hasMoveDown}
            onClick={onMoveDownItem as never}
            uiSchema={uiSchema}
            registry={registry}
          />
        </>
      ) : null}
      {hasCopy ? (
        <CopyButton
          id={buttonId(fieldPathId, "copy")}
          disabled={locked}
          onClick={onCopyItem as never}
          uiSchema={uiSchema}
          registry={registry}
        />
      ) : null}
      {hasRemove ? (
        <RemoveButton
          id={buttonId(fieldPathId, "remove")}
          disabled={locked}
          onClick={onRemoveItem as never}
          uiSchema={uiSchema}
          registry={registry}
        />
      ) : null}
    </>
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
      <Text variant={kind === "title" ? "large" : "muted"}>{value}</Text>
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
        size="sm"
        disabled={props.disabled}
        onPress={() => props.onClick?.(standInEvent())}
      >
        <Text>{props.registry.translateString(text)}</Text>
      </Button>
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
    <Button testID="submit" onPress={() => context?.submit?.()}>
      {/* RJSF defaults submitText to "Submit" */}
      <Text>{submitText}</Text>
    </Button>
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

/** The form's error list, shown when an app sets `showErrorList` ("top" or "bottom"). */
function ErrorListTemplate({ errors, registry }: ErrorListProps) {
  return (
    <View
      testID="error-list"
      role="alert"
      className="gap-1 rounded-lg border border-destructive p-3"
    >
      <Text className="text-sm font-medium text-destructive">
        {registry.translateString(TranslatableString.ErrorsLabel)}
      </Text>
      {errors.map((error, i) => (
        <Text key={i} className="text-sm text-destructive">
          {error.stack}
        </Text>
      ))}
    </View>
  );
}

function UnsupportedFieldTemplate(props: { reason?: string; registry: Registry }) {
  return (
    <Text className="text-sm text-destructive">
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
      <Text variant="muted">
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
  ArrayFieldItemButtonsTemplate,
  BaseInputTemplate: TextWidget,
  DescriptionFieldTemplate: textTemplate("description"),
  TitleFieldTemplate: textTemplate("title"),
  ErrorListTemplate,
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

/** Names a control after its field label (FieldTemplate's `<id>_label`), or by the label text when that is hidden. */
function labelledBy(id: string, label: string, hideLabel?: boolean) {
  return hideLabel || !label
    ? { "aria-label": label || undefined }
    : { "aria-labelledby": `${id}_label` };
}

function keyboardFor(numeric: boolean, inputType: unknown) {
  if (numeric) return "numeric" as const;
  switch (inputType) {
    case "email":
      return "email-address" as const;
    case "url":
      return "url" as const;
    case "tel":
      return "phone-pad" as const;
    default:
      return "default" as const;
  }
}

/** text, email, url, password, updown, textarea and phone: one input with the matching keyboard. */
function TextWidget(props: WidgetProps) {
  const {
    id,
    value,
    label,
    hideLabel,
    onChange,
    onBlur,
    onFocus,
    autofocus,
    disabled,
    readonly,
    placeholder,
    options,
    schema,
    rawErrors = [],
  } = props;
  const numeric = schema.type === "number" || schema.type === "integer";
  const { inputType } = options;
  const verbatim = inputType === "email" || inputType === "url" || inputType === "password";
  const Control = options.widget === "textarea" ? Textarea : Input;
  return (
    <Control
      testID={id}
      {...labelledBy(id, label, hideLabel)}
      invalid={rawErrors.length > 0}
      value={value === undefined || value === null ? "" : String(value)}
      placeholder={placeholder || undefined}
      editable={!disabled && !readonly}
      autoFocus={autofocus}
      keyboardType={keyboardFor(numeric, inputType)}
      autoCapitalize={verbatim ? "none" : undefined}
      autoCorrect={verbatim ? false : undefined}
      // ui:autocomplete, else what the keyboard type implies
      autoComplete={
        (options.autocomplete as never) ??
        (inputType === "email" ? "email" : inputType === "password" ? "password" : undefined)
      }
      secureTextEntry={inputType === "password"}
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

/** checkbox and switch: a Switch with its label beside it; pressing the label toggles too. */
function BooleanWidget(props: WidgetProps) {
  const { id, value, onChange, label, hideLabel, disabled, readonly, required } =
    props;
  const locked = Boolean(disabled || readonly);
  const checked = Boolean(value);
  return (
    <View className="flex-row items-center gap-3">
      <Switch
        testID={id}
        {...labelledBy(id, label, hideLabel)}
        checked={checked}
        disabled={locked}
        onCheckedChange={onChange}
      />
      {hideLabel || !label ? null : (
        <Label
          testID={`${id}_label`}
          nativeID={`${id}_label`}
          disabled={locked}
          onPress={locked ? undefined : () => onChange(!checked)}
          className="font-normal"
        >
          {label}
          {required ? " *" : ""}
        </Label>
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
