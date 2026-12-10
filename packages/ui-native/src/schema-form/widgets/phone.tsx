/**
 * `phone`: a `phone-pad` input that stores the number the way the web `phone`
 * widget does, as one string in international form ("+905321234567").
 *
 * The keyboard has no space key, so the widget keeps digits and a leading `+`
 * and drops any other character as it is typed. A number typed without its
 * `+` and country code is stored without them; a country picker is the
 * follow-up (the plan's out-of-scope list).
 */
import type { WidgetProps } from "@rjsf/utils";
import { Input } from "../primitives/input";
import { useCellInputClass } from "../table-cell";

/** The stored form of what was typed: digits, with a leading "+" if the text starts with one. */
export function normalizePhone(text: string): string {
  const digits = text.replace(/\D/g, "");
  return /^\s*\+/.test(text) ? `+${digits}` : digits;
}

export function PhoneWidget(props: WidgetProps) {
  const { id, value, onChange, options, label, hideLabel, placeholder, disabled, readonly, rawErrors = [] } = props;
  const locked = Boolean(disabled || readonly);
  const cellClass = useCellInputClass();
  return (
    <Input
      testID={id}
      className={cellClass}
      {...(hideLabel || !label
        ? { accessibilityLabel: label || undefined }
        : { "aria-labelledby": `${id}_label` })}
      invalid={rawErrors.length > 0}
      value={typeof value === "string" ? value : ""}
      placeholder={placeholder || "+00 000 000 0000"}
      editable={!locked}
      keyboardType="phone-pad"
      autoComplete={(options.autocomplete as never) ?? "tel"}
      onChangeText={(text) => {
        const next = normalizePhone(text);
        onChange(next === "" ? options.emptyValue : next);
      }}
      onBlur={() => props.onBlur(id, value)}
      onFocus={() => props.onFocus(id, value)}
    />
  );
}
