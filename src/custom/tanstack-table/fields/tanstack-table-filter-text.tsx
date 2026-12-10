import { CirclePlusIcon } from "lucide-react";
import { Column } from "@tanstack/react-table";

import { useEffect, useState } from "react";
import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import {
  Command,
  CommandInput,
} from "@ayasofyazilim-clomerce/ui/components/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@ayasofyazilim-clomerce/ui/components/popover";
import { Separator } from "@ayasofyazilim-clomerce/ui/components/separator";
import { useDebounce } from "@ayasofyazilim-clomerce/ui/hooks/use-debounce";
import { useTanstackTableLabels } from "../labels";
import { TanstackTableLabels } from "../types";

interface TanstackTableTextFilterProps<TData, TValue> {
  accessorKey: string;
  column?: Column<TData, TValue>;
  onFilter: (accessorKey: string, selectedValues: string) => void;
  params: URLSearchParams;
  title?: string;
  labels?: Pick<TanstackTableLabels, "cleanFilter">;
}

export function TanstackTableTextFilter<TData, TValue>({
  column,
  title: _title,
  accessorKey,
  params,
  onFilter,
  labels: _labels,
}: TanstackTableTextFilterProps<TData, TValue>) {
  const labels = useTanstackTableLabels(_labels);
  const title = _title || column?.columnDef?.meta?.toString() || accessorKey;
  const [searchInput, setSearchInput] = useState("");
  const filterValue = useDebounce(searchInput || "", 500);

  useEffect(() => {
    if (params?.get(accessorKey) !== filterValue) {
      onFilter(accessorKey, filterValue);
    }
  }, [filterValue, accessorKey, onFilter, params]);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-8 border-dashed">
          <CirclePlusIcon className="mr-2 h-4 w-4" />
          {title}
          {filterValue?.length > 0 && (
            <>
              <Separator orientation="vertical" className="mx-2 h-4" />
              <div className="hidden space-x-1 lg:flex">{filterValue}</div>
            </>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[200px] p-0" align="start">
        <Command>
          <CommandInput
            placeholder={title}
            value={searchInput}
            onValueChange={(value) => setSearchInput(value)}
          />
        </Command>
        <div className="p-1">
          <Button
            onClick={() => setSearchInput("")}
            variant="ghost"
            className="justify-center text-center w-full hover:bg-accent text-accent-foreground"
          >
            {labels.cleanFilter}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
