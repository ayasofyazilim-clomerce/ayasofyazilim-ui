import {
  ariaDescribedByIds,
  enumOptionSelectedValue,
  enumOptionValueDecoder,
  enumOptionValueEncoder,
  EnumOptionsType,
  FormContextType,
  GenericObjectType,
  OptionValueFormat,
  RJSFSchema,
  StrictRJSFSchema,
  TranslatableString,
  WidgetProps,
} from "@rjsf/utils";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@ayasofyazilim-clomerce/ui/components/select";
import { Selectable } from "@ayasofyazilim-clomerce/ui/custom/selectable";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import { Input } from "@ayasofyazilim-clomerce/ui/components/input";
import { XIcon } from "lucide-react";
import { useRef } from "react";
import { useExternalValueKey } from "./use-external-value-key";

interface MappedItem {
  /** The value Radix / Selectable work with (always a string). */
  value: string;
  label: string;
  disabled: boolean;
}

/** The `SelectWidget` renders enum options as a single select or, for arrays,
 * a multi-select, following RJSF's widget contract: `ui:placeholder`,
 * `enumDisabled`, `optionValueFormat`, readonly, onFocus / onBlur and
 * aria-describedby.
 *
 * An optional single select with a value shows a clear button that reports
 * the field's emptyValue. Its aria-label is `ui:options.labels.clear`, or else
 * the form's `translateString` for `TranslatableString.ClearLabel` ("Clear" in
 * RJSF's English strings), so an app's translator names it in every language.
 *
 * `optionValueFormat` defaults to "realValue" (RJSF's own default is
 * "indexed"): the option values in the DOM stay the enum values themselves, as
 * they always were here, while non-string enums (numbers, booleans) now come
 * back as their real type instead of a string.
 */
export function SelectWidget<
  T = unknown,
  S extends StrictRJSFSchema = RJSFSchema,
  F extends FormContextType = GenericObjectType,
>({
  id,
  htmlName,
  options,
  required,
  disabled,
  value,
  multiple,
  onChange,
  onBlur,
  onFocus,
  autofocus,
  placeholder,
  readonly,
  rawErrors = [],
  registry,
}: WidgetProps<T, S, F>) {
  const { enumDisabled, emptyValue: optEmptyValue } = options;
  const clearLabel =
    (options.labels as { clear?: string } | undefined)?.clear ??
    registry.translateString(TranslatableString.ClearLabel);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const enumOptions = options.enumOptions as EnumOptionsType<S>[] | undefined;
  const format: OptionValueFormat =
    (options.optionValueFormat as OptionValueFormat | undefined) ??
    "realValue";
  const items: MappedItem[] = (enumOptions ?? []).map(
    ({ value: enumValue, label }, index) => ({
      value: enumOptionValueEncoder(enumValue, index, format),
      label,
      disabled: Array.isArray(enumDisabled) && enumDisabled.includes(enumValue),
    })
  );
  const decode = (selected: string | string[]) =>
    enumOptionValueDecoder(selected, enumOptions, format, optEmptyValue);
  // Older callers used `ui:emptyValue` as the placeholder text; keep that as
  // the fallback when it is a string.
  const placeholderText =
    placeholder ||
    (typeof optEmptyValue === "string" ? optEmptyValue : undefined);
  const hasErrors = rawErrors.length > 0;
  const { key: selectableKey, markEmitted } = useExternalValueKey(value);
  const cnClassName = cn("w-full", { "border-destructive": hasErrors });

  const selected = enumOptionSelectedValue<S>(
    value,
    enumOptions,
    Boolean(multiple),
    format,
    multiple ? [] : ""
  );

  if (readonly && !multiple) {
    const label = items.find((item) => item.value === selected)?.label ?? "";
    return (
      <Input
        id={id}
        name={htmlName || id}
        readOnly
        className={cnClassName}
        value={label}
        aria-describedby={ariaDescribedByIds(id)}
      />
    );
  }

  if (!multiple) {
    const clearable = !required && !disabled && selected !== "";
    return (
      <div className="relative w-full">
        <Select
          name={htmlName || id}
          required={required}
          disabled={disabled || readonly}
          value={selected as string}
          onValueChange={(val) => onChange(decode(val))}
        >
          <SelectTrigger
            ref={triggerRef}
            id={id}
            disabled={disabled || readonly}
            className={cn(cnClassName, {
              "*:data-[slot=select-value]:pr-6": clearable,
            })}
            autoFocus={autofocus}
            aria-invalid={hasErrors || undefined}
            aria-describedby={ariaDescribedByIds(id)}
            onFocus={() => onFocus(id, value)}
            onBlur={() => onBlur(id, value)}
          >
            <SelectValue placeholder={placeholderText} />
          </SelectTrigger>
          <SelectContent>
            {items.map((item) => (
              <SelectItem
                disabled={item.disabled}
                key={item.value}
                value={item.value}
              >
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {clearable && (
          <button
            type="button"
            aria-label={clearLabel}
            className="absolute top-1/2 right-8 -translate-y-1/2 rounded-sm p-0.5 text-muted-foreground hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 outline-none"
            onClick={() => {
              onChange(optEmptyValue);
              triggerRef.current?.focus();
            }}
          >
            <XIcon className="size-4" aria-hidden />
          </button>
        )}
      </div>
    );
  }

  const selectedKeys = (selected as string[]) ?? [];
  return (
    <Selectable<MappedItem>
      // Selectable keeps its selection in state seeded from defaultValue, so a
      // value changed from outside (another record, a reset) needs a fresh
      // instance - but not the user's own pick, which would close it.
      key={selectableKey}
      id={id}
      getKey={(opt) => opt.value}
      getLabel={(opt) => opt.label}
      getDisabled={(opt) => opt.disabled}
      options={items}
      defaultValue={items.filter((item) => selectedKeys.includes(item.value))}
      onChange={(val) => {
        const next = decode(val.map((item) => item.value));
        markEmitted(next);
        onChange(next);
      }}
      disabled={disabled || readonly}
      makeAChoiceText={placeholderText}
    />
  );
}
