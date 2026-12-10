"use client";

import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import { Label } from "@ayasofyazilim-clomerce/ui/components/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@ayasofyazilim-clomerce/ui/components/select";
import type { DateSelectType } from "..";

function DateField({
  filter,
  isPending,
  clearText = "Clear",
}: {
  filter: DateSelectType;
  isPending: boolean;
  clearText?: string;
}) {
  return (
    <div className="grid items-center gap-1.5" key={filter.title}>
      <Label htmlFor={filter.id}>{filter.title}</Label>
      <Select
        onValueChange={filter.onChange}
        value={filter.value}
        disabled={isPending}
      >
        <SelectTrigger id={filter.id} className="w-full">
          <SelectValue placeholder={filter.placeholder || "Select a date"} />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectLabel>{filter.title}</SelectLabel>
            {filter.options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectGroup>
          <Button
            className="w-full px-2"
            variant="secondary"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              filter.onChange("");
            }}
          >
            {clearText}
          </Button>
        </SelectContent>
      </Select>
    </div>
  );
}

export default DateField;
