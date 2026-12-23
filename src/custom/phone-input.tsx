"use client";

import { PhoneIcon } from "lucide-react";
import React, { useState } from "react";
import PhoneInputWithCountrySelect, {
  Country,
  FlagProps,
  getCountryCallingCode,
  parsePhoneNumber,
} from "react-phone-number-input";
import flags from "react-phone-number-input/flags";

import { Input } from "@ayasofyazilim-clomerce/ui/components/input";
import {
  KEEP_FOCUS_COLORS,
  useFieldAria,
} from "@ayasofyazilim-clomerce/ui/lib/field-aria.internal";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "../components/select";
// import { FieldErrorTemplate } from "./schema-form/fields";
export type PhoneInputValues = {
  value: string | undefined;
  parsed: ReturnType<typeof parsePhoneNumber>;
};
export type PhoneInputProps = {
  id: string;
  name?: string;
  placeholder?: string;
  defaultValue?: string | undefined;
  value?: string;
  onChange?: (values: PhoneInputValues) => void;
  disabled?: boolean;
  className?: string;
  required?: boolean;
  defaultCountry?: string;
  /** Text for the controls; each one falls back to its English default. */
  labels?: PhoneInputLabels;
};
export type PhoneInputLabels = {
  /** aria-label of the country select. */
  selectCountry?: string;
};
const defaultPhoneInputLabels: Required<PhoneInputLabels> = {
  selectCountry: "Select country",
};
export function PhoneInput({
  id,
  name,
  placeholder,
  defaultValue,
  value: initialValue,
  onChange,
  disabled,
  required,
  className,
  defaultCountry = "US",
  labels,
}: PhoneInputProps) {
  const selectCountryLabel =
    labels?.selectCountry ?? defaultPhoneInputLabels.selectCountry;
  const fieldAria = useFieldAria();
  const [value, setValue] = useState(initialValue || defaultValue || "");
  // Follow `value` when it changes from outside (a new record, a reset). The
  // value the user just typed comes back equal to the state, so nothing moves.
  const [seenValue, setSeenValue] = useState(initialValue);
  if (initialValue !== seenValue) {
    setSeenValue(initialValue);
    setValue(initialValue || "");
  }
  return (
    <>
      <PhoneInputWithCountrySelect
        className={cn("flex rounded-r-md shadow-xs", className)}
        international
        flagComponent={FlagComponent}
        defaultCountry={defaultCountry as Country}
        countrySelectComponent={(props) =>
          CountrySelect({ ...props, id, ariaLabel: selectCountryLabel })
        }
        inputComponent={_PhoneInput}
        {...fieldAria}
        id={id}
        required={required}
        data-testid={id}
        disabled={disabled}
        name={name}
        placeholder={placeholder}
        value={value}
        onChange={(newValue) => {
          setValue(newValue ?? "");
          if (onChange) {
            onChange({
              value: newValue ?? undefined,
              parsed: parsePhoneNumber(newValue || ""),
            });
          }
        }}
      />
    </>
  );
}

// Use forwardRef to support refs from react-phone-number-input
const _PhoneInput = React.forwardRef<
  HTMLInputElement,
  React.ComponentProps<"input">
>(({ className, ...props }, ref) => (
  <Input
    data-testid={`${props.id}_input`}
    data-slot="input-group-control"
    className={cn(
      "-ms-px rounded-s-none rounded-l-none! shadow-none focus-visible:z-10",
      "aria-invalid:border-input",
      KEEP_FOCUS_COLORS,
      className
    )}
    ref={ref}
    {...props}
  />
));

_PhoneInput.displayName = "_PhoneInput";

type CountrySelectProps = {
  id: string;
  ariaLabel: string;
  disabled?: boolean;
  value: Country;
  onChange?: (value: Country) => void;
  options: { label: string; value: Country | undefined }[];
};

const CountrySelect = ({
  id,
  ariaLabel,
  disabled,
  value,
  onChange,
  options,
}: CountrySelectProps) => {
  const handleSelect = (value: Country) => {
    if (!onChange) return;
    onChange(value);
  };
  return (
    <Select
      disabled={disabled}
      value={value}
      data-testid={`${id}_select`}
      onValueChange={handleSelect}
    >
      <SelectTrigger
        aria-label={ariaLabel}
        className="border-r-0 rounded-r-none shadow-none"
      >
        <FlagComponent country={value} countryName={value} aria-hidden="true" />
      </SelectTrigger>
      <SelectContent>
        {options
          .filter((x) => x.value)
          .map((option, i) => {
            if (!option.value) return null;
            return (
              <SelectItem
                key={option.value + i}
                value={option.value}
                data-testid={`${id}_${option.value}`}
              >
                {option.label}
                {option.value && `+${getCountryCallingCode(option.value)}`}
              </SelectItem>
            );
          })}
      </SelectContent>
    </Select>
  );
};

const FlagComponent = ({ country, countryName }: FlagProps) => {
  const Flag = flags[country];

  return (
    <span className="w-5 overflow-hidden rounded-sm">
      {Flag ? (
        <Flag title={countryName} />
      ) : (
        <PhoneIcon size={16} aria-hidden="true" />
      )}
    </span>
  );
};
