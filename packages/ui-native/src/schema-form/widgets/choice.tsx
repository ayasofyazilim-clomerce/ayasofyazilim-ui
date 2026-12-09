/**
 * The choice widgets on @rn-primitives: select (one value, or many as a list
 * of checkboxes), radio, checkboxes, and the single checkbox and switch.
 *
 * Options are addressed by their position (`<id>-<n>`, the same ids as the
 * web widgets), and the stored value is always the enum value itself, not its
 * position, so a choice stores exactly what the web SchemaForm stores.
 */
import {
  enumOptionsIsSelected,
  TranslatableString,
  type WidgetProps,
} from "@rjsf/utils";
import { View } from "react-native";
import { Checkbox, CheckboxItem } from "../primitives/checkbox";
import { Label } from "../primitives/label";
import { RadioGroup, RadioGroupItem } from "../primitives/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../primitives/select";
import { Switch } from "../primitives/switch";

type EnumOption = { value: unknown; label: string };

/** The Select's item for "no value" (an optional field can be cleared). */
const CLEAR = "__clear__";

function enumOptionsOf(options: WidgetProps["options"]): EnumOption[] {
  return (options.enumOptions ?? []) as EnumOption[];
}

function isDisabled(options: WidgetProps["options"], value: unknown) {
  return ((options.enumDisabled ?? []) as unknown[]).includes(value);
}

function indexOfValue(enumOptions: EnumOption[], value: unknown) {
  return enumOptions.findIndex((o) => enumOptionsIsSelected(o.value, value));
}

/** One value of an enum: a Select (or a radio group). Clearing an optional one stores emptyValue. */
export function SelectWidget(props: WidgetProps) {
  const { id, value, onChange, options, disabled, readonly, required, multiple, registry, label, placeholder } = props;
  if (multiple) return <CheckboxesWidget {...props} />;
  const enumOptions = enumOptionsOf(options);
  const index = indexOfValue(enumOptions, value);
  const locked = Boolean(disabled || readonly);
  const clearable = !required && index >= 0;
  return (
    <Select
      value={index >= 0 ? { value: String(index), label: enumOptions[index]!.label } : undefined}
      disabled={locked}
      onValueChange={(option) => {
        if (!option || option.value === CLEAR) return onChange(options.emptyValue);
        onChange(enumOptions[Number(option.value)]!.value);
      }}
    >
      <SelectTrigger testID={id} accessibilityLabel={label || undefined}>
        <SelectValue placeholder={placeholder || ""} />
      </SelectTrigger>
      <SelectContent>
        {clearable ? (
          <SelectItem testID={`${id}__clear`} value={CLEAR} label={registry.translateString(TranslatableString.ClearButton)} />
        ) : null}
        {enumOptions.map((opt, i) => (
          <SelectItem
            key={String(i)}
            testID={`${id}-${i}`}
            value={String(i)}
            label={opt.label}
            disabled={locked || isDisabled(options, opt.value)}
          />
        ))}
      </SelectContent>
    </Select>
  );
}

/** One value of an enum as a radio group; pressing an option's label selects it too. */
export function RadioWidget(props: WidgetProps) {
  const { id, value, onChange, options, disabled, readonly } = props;
  const enumOptions = enumOptionsOf(options);
  const index = indexOfValue(enumOptions, value);
  const locked = Boolean(disabled || readonly);
  return (
    <RadioGroup
      testID={id}
      value={index >= 0 ? String(index) : ""}
      onValueChange={(next) => onChange(enumOptions[Number(next)]!.value)}
    >
      {enumOptions.map((opt, i) => (
        <RadioGroupItem
          key={String(i)}
          testID={`${id}-${i}`}
          value={String(i)}
          label={opt.label}
          disabled={locked || isDisabled(options, opt.value)}
          accessibilityLabel={opt.label}
        />
      ))}
    </RadioGroup>
  );
}

/** An array of enum values: one checkbox per option. */
export function CheckboxesWidget(props: WidgetProps) {
  const { id, value, onChange, options, disabled, readonly } = props;
  const enumOptions = enumOptionsOf(options);
  const locked = Boolean(disabled || readonly);
  const current: unknown[] = Array.isArray(value) ? value : [];
  return (
    <View testID={id} className="gap-2">
      {enumOptions.map((opt, i) => {
        const checked = current.some((v) => enumOptionsIsSelected(opt.value, v));
        return (
          <CheckboxItem
            key={String(i)}
            testID={`${id}-${i}`}
            label={opt.label}
            checked={checked}
            disabled={locked || isDisabled(options, opt.value)}
            onCheckedChange={(next) =>
              onChange(
                next
                  ? [...current, opt.value]
                  : current.filter((v) => !enumOptionsIsSelected(opt.value, v))
              )
            }
          />
        );
      })}
    </View>
  );
}

/** A boolean as a checkbox or a switch, with its label beside it; pressing the label toggles too. */
function ToggleWidget({
  props,
  control,
}: {
  props: WidgetProps;
  control: "checkbox" | "switch";
}) {
  const { id, value, onChange, label, hideLabel, disabled, readonly, required } = props;
  const locked = Boolean(disabled || readonly);
  const checked = Boolean(value);
  const Control = control === "switch" ? Switch : Checkbox;
  return (
    <View className="flex-row items-center gap-3">
      <Control
        testID={id}
        accessibilityLabel={hideLabel || !label ? label || undefined : undefined}
        aria-labelledby={hideLabel || !label ? undefined : `${id}_label`}
        checked={checked}
        disabled={locked}
        onCheckedChange={(next: boolean) => onChange(next)}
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

export function CheckboxWidget(props: WidgetProps) {
  return <ToggleWidget props={props} control="checkbox" />;
}

export function SwitchWidget(props: WidgetProps) {
  return <ToggleWidget props={props} control="switch" />;
}
