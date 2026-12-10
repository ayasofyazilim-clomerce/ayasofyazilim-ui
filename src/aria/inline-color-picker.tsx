"use client";

import * as React from "react";
import {
  Color,
  ColorArea,
  ColorField,
  ColorPicker,
  ColorSlider,
  ColorThumb,
  Input,
  Label,
  SliderTrack,
  parseColor,
} from "react-aria-components";
import { cn } from "../lib/utils";

export interface InlineColorPickerLabels {
  label: string;
  area: string;
  hue: string;
  hex: string;
}

export const DEFAULT_INLINE_COLOR_PICKER_LABELS: InlineColorPickerLabels = {
  label: "Colour",
  area: "Saturation and brightness",
  hue: "Hue",
  hex: "Hex",
};

export interface InlineColorPickerProps {
  /** "#rrggbb" */
  value: string;
  /** Always "#rrggbb", lower case. */
  onChange: (hex: string) => void;
  labels?: Partial<InlineColorPickerLabels>;
  /** Default "color-picker": `-area`, `-hue`, `-hex`. */
  testIdPrefix?: string;
  className?: string;
}

function toHsb(value: string, fallback: Color): Color {
  try {
    return parseColor(value).toFormat("hsb");
  } catch {
    return fallback;
  }
}

const hexOf = (color: Color) => color.toString("hex").toLowerCase();

const thumbClassName =
  "border-background ring-ring/50 top-[50%] size-5 rounded-full border-2 shadow-md data-[focus-visible]:ring-[3px]";

export function InlineColorPicker({
  value,
  onChange,
  labels,
  testIdPrefix = "color-picker",
  className,
}: InlineColorPickerProps) {
  const text = { ...DEFAULT_INLINE_COLOR_PICKER_LABELS, ...labels };
  const labelId = React.useId();
  const [color, setColor] = React.useState<Color>(() =>
    toHsb(value, parseColor("#000000").toFormat("hsb")),
  );
  const lastHex = React.useRef(value.toLowerCase());

  // Replace the local colour only when the prop really differs from it, so the
  // hue survives black and greys (their hex equals the echoed prop).
  React.useEffect(() => {
    const incoming = value.toLowerCase();
    lastHex.current = incoming;
    setColor((current) =>
      hexOf(current) === incoming ? current : toHsb(value, current),
    );
  }, [value]);

  function handleChange(picked: Color) {
    // The hex field also accepts #rgba; the picker is opaque.
    const next = picked.withChannelValue("alpha", 1);
    setColor(next.toFormat("hsb"));
    const hex = hexOf(next);
    if (hex !== lastHex.current) {
      lastHex.current = hex;
      onChange(hex);
    }
  }

  return (
    <div
      role="group"
      aria-labelledby={labelId}
      className={cn("flex flex-col gap-3", className)}
    >
      <span id={labelId} className="text-foreground text-sm font-medium">
        {text.label}
      </span>
      <ColorPicker value={color} onChange={handleChange}>
        <ColorArea
          colorSpace="hsb"
          xChannel="saturation"
          yChannel="brightness"
          aria-label={text.area}
          data-testid={`${testIdPrefix}-area`}
          className="border-input h-40 w-full rounded-md border"
        >
          <ColorThumb className={thumbClassName} />
        </ColorArea>
        <ColorSlider
          colorSpace="hsb"
          channel="hue"
          aria-label={text.hue}
          data-testid={`${testIdPrefix}-hue`}
        >
          <SliderTrack className="border-input h-6 w-full rounded-md border">
            <ColorThumb className={thumbClassName} />
          </SliderTrack>
        </ColorSlider>
        <ColorField className="flex flex-col gap-1">
          <Label className="text-foreground text-sm">{text.hex}</Label>
          <Input
            data-testid={`${testIdPrefix}-hex`}
            className="border-input bg-background text-foreground focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 text-sm tabular-nums shadow-xs outline-none focus-visible:ring-[3px]"
          />
        </ColorField>
      </ColorPicker>
    </div>
  );
}
