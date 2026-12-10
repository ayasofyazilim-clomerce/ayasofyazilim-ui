"use client";

import * as React from "react";

import { Badge } from "@ayasofyazilim-clomerce/ui/components/badge";
import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@ayasofyazilim-clomerce/ui/components/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@ayasofyazilim-clomerce/ui/components/popover";
import { ScrollArea } from "@ayasofyazilim-clomerce/ui/components/scroll-area";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@ayasofyazilim-clomerce/ui/components/tooltip";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import { CheckIcon, Globe } from "lucide-react";

export const lang = {
  searchText: "Find",
  searchEmptyValue: "No country found.",
  defaultValue: {
    label: "Test",
    value: "tr",
  },
  countries: [
    {
      cultureName: "en",
      uiCultureName: "en",
      displayName: "English",
      flagIcon: "en",
      isEnabled: true,
      isDefaultLanguage: true,
      concurrencyStamp: "1a736aee0303420f9394ce3a98523e34",
      creationTime: "2024-03-21T08:43:33.6867177",
      creatorId: null,
      id: "75fe277d-5138-285d-8088-3a1171b61635",
      extraProperties: {},
    },
    {
      cultureName: "tr",
      uiCultureName: "tr",
      displayName: "Türkçe",
      flagIcon: "tr",
      isEnabled: true,
      isDefaultLanguage: false,
      concurrencyStamp: "095c8922c1b148bd9e161beca3c635ac",
      creationTime: "2024-03-21T08:43:33.6892353",
      creatorId: null,
      id: "a8483e30-e0e6-e4e8-f2ff-3a1171b61638",
      extraProperties: {},
    },
  ],
};
export type CountryItem = {
  concurrencyStamp?: string;
  creationTime?: string;
  creatorId?: string | null;
  cultureName?: string | null;
  direction?: "rtl" | "ltr" | null;
  displayName?: string | null;
  extraProperties?: object | null;
  flagIcon?: string | null;
  id?: string | null;
  isDefaultLanguage?: boolean;
  isEnabled?: boolean;
  twoLetterISOLanguageName?: string | null;
  uiCultureName?: string | null;
};

type CountrySelectorProps = {
  countries?: Array<CountryItem>;
  defaultValue?: string;
  menuAlign?: "start" | "center" | "end";
  onValueChange?: (value: string) => void;
  searchEmptyValue?: string;
  searchText?: string;
  showLabel?: boolean;
  showFlag?: boolean;
  /** Shown in a tooltip on the trigger when set. */
  tooltipText?: string;
  className?: string;
  /**
   * The trigger's accessible name; the selected country's name follows it. Default `"Country"`.
   */
  triggerLabel?: string;
  /** The badge text for a country without a `flagIcon`. Default `"N/A"`. */
  noFlagText?: string;
};

export function CountrySelector({
  searchText,
  searchEmptyValue,
  defaultValue,
  menuAlign = "end",
  showLabel = true,
  showFlag = false,
  countries = [],
  onValueChange,
  className,
  tooltipText,
  triggerLabel = "Country",
  noFlagText = "N/A",
}: CountrySelectorProps) {
  const [open, setOpen] = React.useState(false);
  const [value, setValue] = React.useState<string>(defaultValue || "");
  const selected = countries.find(
    (country) =>
      !!value &&
      country.cultureName?.toLocaleLowerCase() === value.toLocaleLowerCase()
  );
  const triggerName = selected?.displayName
    ? `${triggerLabel} ${selected.displayName}`
    : triggerLabel;

  function onSelect(currentValue: string) {
    setValue(currentValue);
    setOpen(false);
    if (onValueChange) onValueChange(currentValue);
  }
  const trigger = (
    <PopoverTrigger asChild>
      <Button
        role="combobox"
        variant="ghost"
        size="icon"
        aria-expanded={open}
        aria-label={triggerName}
        className={cn(className)}
      >
        <Globe />
      </Button>
    </PopoverTrigger>
  );
  return (
    <Popover open={open} onOpenChange={setOpen}>
      {tooltipText ? (
        <Tooltip>
          <TooltipTrigger asChild>{trigger}</TooltipTrigger>
          <TooltipContent>{tooltipText}</TooltipContent>
        </Tooltip>
      ) : (
        trigger
      )}
      <PopoverContent className="w-40 p-0" align={menuAlign}>
        <Command
          filter={(commandValue, search) => {
            if (
              commandValue.includes(search) ||
              countries
                .find(
                  (i) =>
                    i.cultureName?.toLocaleLowerCase() ===
                    commandValue.toLocaleLowerCase()
                )
                ?.displayName?.toLocaleLowerCase()
                ?.includes(search.toLocaleLowerCase())
            )
              return 1;
            return 0;
          }}
        >
          <ScrollArea className="h-full overflow-auto">
            <CommandList className="h-full overflow-visible">
              <CommandInput placeholder={searchText} className="h-9 text-xs" />
              <CommandEmpty>{searchEmptyValue}</CommandEmpty>
              <CommandGroup>
                {countries.map((country) => {
                  const isSelected = country === selected;
                  return (
                    <CommandItem
                      key={country.cultureName}
                      value={`${country.cultureName}` || ""}
                      onSelect={(currentValue: string) =>
                        onSelect(currentValue)
                      }
                      aria-checked={isSelected}
                      data-checked={isSelected}
                    >
                      <SelectedCountry
                        {...country}
                        showFlag={showFlag}
                        showLabel={showLabel}
                        noFlagText={noFlagText}
                      />
                      <CheckIcon
                        aria-hidden="true"
                        className={cn(
                          "size-4",
                          isSelected ? "opacity-100" : "opacity-0"
                        )}
                      />
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            </CommandList>
          </ScrollArea>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

type SelectedCountryProps = Partial<CountryItem> & {
  showLabel?: boolean;
  showFlag?: boolean;
  noFlagText?: string;
};
const SelectedCountry = ({
  displayName,
  flagIcon = "",
  direction,
  showLabel = true,
  showFlag,
  noFlagText,
}: SelectedCountryProps) => (
  <div
    className={`${direction === "rtl" && "flex-row-reverse"} rtl:flex-row-reverse flex w-full justify-between gap-2 overflow-hidden items-center`}
  >
    {showLabel && (
      <span className="text-xs text-foreground">{displayName}</span>
    )}
    <div className="h-auto">
      {showFlag && (
        <img
          src={`https://cdn.jsdelivr.net/gh/lipis/flag-icons/flags/1x1/${flagIcon}.svg`}
          alt={displayName || ""}
          className="w-6 h-6 object-cover rounded-full"
        />
      )}
      {!showFlag && (
        <Badge className="text-xs py-0 px-1">
          {flagIcon?.toUpperCase() || noFlagText}
        </Badge>
      )}
    </div>
    {/* <div className="w-6 h-6"> */}
    {/* {showFlag  ?<img */}
    {/* className="w-6 h-6 object-cover rounded-full" */}
    {/* src={`https://cdn.jsdelivr.net/gh/lipis/flag-icons/flags/1x1/${flagIcon}.svg`} */}
    {/* alt={displayName || ''} */}
    {/* />: <} */}
    {/* </div> */}
  </div>
);
