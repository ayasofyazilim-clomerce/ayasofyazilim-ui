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
 * `__copy`, "submit", "error-list", "grid-row" / "grid-col", and "table-header"
 * (the header row of a table-mode array).
 */
import { withTheme } from "@rjsf/core";
import {
  ADDITIONAL_PROPERTY_FLAG,
  buttonId,
  canExpand,
  getSubmitButtonOptions,
  getTemplate,
  getUiOptions,
  orderProperties,
  TranslatableString,
  type ArrayFieldItemButtonsTemplateProps,
  type ArrayFieldItemTemplateProps,
  type ArrayFieldTemplateProps,
  type ErrorListProps,
  type FieldTemplateProps,
  type ObjectFieldTemplateProps,
  type Registry,
  type RJSFSchema,
  type UiSchema,
  type WidgetProps,
} from "@rjsf/utils";
import { createContext, forwardRef, Fragment, useContext, type ReactNode } from "react";
import { ScrollView, useWindowDimensions, View } from "react-native";
import { Button } from "./primitives/button";
import { Input, Textarea } from "./primitives/input";
import { Label } from "./primitives/label";
import { Text } from "./primitives/text";
import {
  CheckboxesWidget,
  CheckboxWidget,
  RadioWidget,
  SelectWidget,
  SwitchWidget,
} from "./widgets/choice";
import { DateTimeWidget, DateWidget } from "./widgets/date";
import { PhoneWidget } from "./widgets/phone";

/**
 * What the native templates read from the Form's context: the submit handler
 * (set by NativeSchemaForm) and `useTableForArrayFields`, which draws arrays
 * of objects as a table (the web prop of the same name).
 */
export interface NativeFormContext {
  submit?: () => void;
  useTableForArrayFields?: boolean;
}

/** Table mode: every cell is this wide, so the header and each row line up without measuring. */
const TABLE_CELL_WIDTH = 176;
/** Table mode: the last column holds the item buttons (move, copy, remove) or the array's add button. */
const TABLE_TOOLBAR_WIDTH = 280;

/** Table mode: a cell's text input is borderless, as a cell of a grid is. */
const TABLE_INPUT_CLASS = "border-0 bg-transparent px-1";

/** True inside a table-mode cell, so the widget drawn in it can drop its border. */
const InTableCell = createContext(false);

function tableMode(registry: Registry): boolean {
  return Boolean(
    (registry.formContext as NativeFormContext | undefined)?.useTableForArrayFields
  );
}

/** A table-mode array item: its property cells are the row's children. */
function inArrayItem(fieldPathId: { path: (string | number)[] }): boolean {
  return fieldPathId.path.some((part) => typeof part === "number");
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
    fieldPathId,
  } = props;
  if (hidden) return null;
  const showErrors = !hideError && rawErrors.length > 0;
  // Table mode: an item's property is a cell of its row, and the header
  // above the table holds the title, so the cell carries only the control
  // and its errors. An object item draws its properties itself (ObjectFieldTemplate).
  if (inArrayItem(fieldPathId) && tableMode(registry)) {
    if (schema.type === "object") return <>{children}</>;
    return (
      <InTableCell.Provider value>
        <View className="justify-center gap-1 px-2 py-2" style={{ width: TABLE_CELL_WIDTH }}>
          {children}
          {showErrors ? (
            <Text
              testID={`${id}__error`}
              role="alert"
              className="text-sm text-destructive"
            >
              {rawErrors.join("\n")}
            </Text>
          ) : null}
        </View>
      </InTableCell.Provider>
    );
  }
  const WrapIfAdditional = getTemplate(
    "WrapIfAdditionalTemplate",
    registry,
    getUiOptions(uiSchema)
  );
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
  const {
    title,
    description,
    properties,
    schema,
    uiSchema,
    formData,
    registry,
    fieldPathId,
  } = props;
  // A table-mode row holds only its property cells: a title or an add button
  // here would sit in the row outside any cell.
  if (inArrayItem(fieldPathId) && tableMode(registry)) {
    return (
      <>
        {properties.map((p) => (
          <Fragment key={p.name}>{p.content}</Fragment>
        ))}
      </>
    );
  }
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

/**
 * The header's columns, in the order RJSF renders an item's cells: `$ref`
 * items resolved, `ui:order` applied, hidden fields left out, each heading
 * from `ui:title`, then the schema `title`, then the key (the web's rules).
 */
function tableColumns(
  schema: ArrayFieldTemplateProps["schema"],
  uiSchema: ArrayFieldTemplateProps["uiSchema"],
  registry: Registry
): { key: string; title: string }[] {
  const rawItems = schema.items;
  if (!rawItems || typeof rawItems !== "object" || Array.isArray(rawItems)) {
    return [];
  }
  const itemSchema = registry.schemaUtils.retrieveSchema(rawItems as RJSFSchema);
  const properties = (itemSchema.properties ?? {}) as Record<string, RJSFSchema>;
  const itemsUiSchema = (
    typeof uiSchema?.items === "function" ? undefined : uiSchema?.items
  ) as UiSchema | undefined;
  const order = getUiOptions(itemsUiSchema).order as string[] | undefined;
  return orderProperties(Object.keys(properties), order)
    .filter(
      (key) => getUiOptions(itemsUiSchema?.[key] as UiSchema).widget !== "hidden"
    )
    .map((key) => {
      const propertySchema =
        typeof properties[key] === "object"
          ? registry.schemaUtils.retrieveSchema(properties[key])
          : undefined;
      const heading =
        (getUiOptions(itemsUiSchema?.[key] as UiSchema).title as string | undefined) ||
        propertySchema?.title ||
        key;
      return { key, title: heading };
    });
}

/**
 * Table mode: a header row of property titles and one row per item, in a
 * horizontal ScrollView so a wide table scrolls sideways. The add button is
 * the header's last cell; each item's buttons are its row's last cell.
 */
function TableArrayFieldTemplate(props: ArrayFieldTemplateProps) {
  const {
    title,
    items,
    canAdd,
    disabled,
    readonly,
    onAddClick,
    uiSchema,
    registry,
    fieldPathId,
    schema,
  } = props;
  const { AddButton } = registry.templates.ButtonTemplates;
  const columns = tableColumns(schema, uiSchema, registry);
  return (
    <View className="gap-3">
      {title ? <Text variant="large">{title}</Text> : null}
      <View className="overflow-hidden rounded-md border border-border">
        <ScrollView horizontal showsHorizontalScrollIndicator>
          <View>
            <View
              testID="table-header"
              className="flex-row items-center border-b border-border bg-muted"
            >
              {columns.map(({ key, title: heading }) => (
                <View
                  key={key}
                  className="justify-center px-2 py-2"
                  style={{ width: TABLE_CELL_WIDTH }}
                >
                  <Text className="text-sm font-medium">{heading}</Text>
                </View>
              ))}
              <View
                className="flex-row justify-end px-2 py-1"
                style={{ width: TABLE_TOOLBAR_WIDTH }}
              >
                {canAdd ? (
                  <AddButton
                    id={`${fieldPathId.$id}__add`}
                    onClick={onAddClick as never}
                    disabled={disabled || readonly}
                    uiSchema={uiSchema}
                    registry={registry}
                  />
                ) : null}
              </View>
            </View>
            {items}
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

function ArrayFieldTemplate(props: ArrayFieldTemplateProps) {
  if (tableMode(props.registry)) return <TableArrayFieldTemplate {...props} />;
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
  if (tableMode(registry)) {
    return (
      <View className="flex-row items-center border-b border-border">
        {children}
        <View
          className="flex-row flex-wrap items-center justify-end gap-2 px-2 py-1"
          style={{ width: TABLE_TOOLBAR_WIDTH }}
        >
          {hasToolbar ? <ButtonsTemplate {...buttonsProps} /> : null}
        </View>
      </View>
    );
  }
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

/** Breakpoints as the web grid uses them (Tailwind's): the widest one the window reaches wins. */
const BREAKPOINTS = [
  ["xl", 1280],
  ["lg", 1024],
  ["md", 768],
  ["sm", 640],
  ["xs", 0],
] as const;

/** The column span (out of 12) for the window width, from `ui:col`'s breakpoint props. */
export function columnSpan(
  spans: Partial<Record<(typeof BREAKPOINTS)[number][0], number>>,
  width: number
): number | undefined {
  for (const [name, min] of BREAKPOINTS) {
    if (width >= min && spans[name] !== undefined) return spans[name];
  }
  return undefined;
}

const GUTTER = 6;

/**
 * `ui:row` is a wrapping row and `ui:col` a column of its span (`xs` … `xl`,
 * out of 12; no span: an equal share of the row). Columns are padded by a
 * gutter and the row takes the negative margin, so the edges line up.
 */
function GridTemplate({
  children,
  column,
  ...rest
}: {
  children?: ReactNode;
  column?: boolean;
} & Partial<Record<(typeof BREAKPOINTS)[number][0], number>>) {
  const { width } = useWindowDimensions();
  if (!column) {
    return (
      <View
        testID="grid-row"
        className="flex-row flex-wrap"
        style={{ marginHorizontal: -GUTTER, rowGap: 12 }}
      >
        {children}
      </View>
    );
  }
  const span = columnSpan(rest, width);
  return (
    <View
      testID="grid-col"
      style={
        span === undefined
          ? { flexGrow: 1, flexBasis: 0, minWidth: 0, paddingHorizontal: GUTTER }
          : { width: `${(span / 12) * 100}%`, paddingHorizontal: GUTTER }
      }
    >
      {/* the gap between stacked fields lives inside the column */}
      <View className="gap-3">{children}</View>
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
  const inCell = useContext(InTableCell);
  return (
    <Control
      testID={id}
      className={inCell ? TABLE_INPUT_CLASS : undefined}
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
  DateWidget,
  DateTimeWidget,
  TimeWidget: TextWidget,
  SelectWidget,
  RadioWidget,
  CheckboxesWidget,
  CheckboxWidget,
  HiddenWidget: Nothing,
  AltDateWidget: UnsupportedWidget,
  AltDateTimeWidget: UnsupportedWidget,
  ColorWidget: UnsupportedWidget,
  FileWidget: UnsupportedWidget,
  RangeWidget: UnsupportedWidget,
  RatingWidget: UnsupportedWidget,
  // portable names RJSF does not know, which SchemaForm registers on the web
  switch: SwitchWidget,
  url: withOptions({ inputType: "url" }),
  phone: PhoneWidget,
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
