"use client";

import { Label } from "@ayasofyazilim-clomerce/ui/components/label";

import { MultiSelect } from "../../multi-select";
import type { MultiSelectType } from "..";

function MultiSelectField({
  filter,
  isPending,
}: {
  filter: MultiSelectType;
  isPending: boolean;
}) {
  return (
    <div className="grid items-center gap-1.5" key={filter.title}>
      <Label htmlFor={filter.id}>{filter.title}</Label>
      <MultiSelect
        id={filter.id}
        onValueChange={filter.onChange}
        options={filter.options}
        defaultValue={filter.value}
        disabled={isPending}
        placeholder={filter.placeholder}
        selectAllLabel={filter.selectAllLabel}
      />
    </div>
  );
}

export default MultiSelectField;
