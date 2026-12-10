"use client";

import * as React from "react";

import { MotionValue, motion, useSpring, useTransform } from "motion/react";
import { useEffect, useState } from "react";
import { twMerge } from "tailwind-merge";
import clsx from "clsx";

const cn = (...args: any[]) => {
  return twMerge(clsx(args));
};

/** Each digit row is this many times the font size: the glyph plus room between rolling digits. */
const ROW_HEIGHT_RATIO = 1.25;

interface AnimatedCounterProps
  extends React.DetailedHTMLProps<
    React.HTMLAttributes<HTMLParagraphElement>,
    HTMLParagraphElement
  > {
  start?: number;
  end?: number;
  duration?: number;
  className?: string;
  fontSize?: number;
  /** Controlled mode - when provided the internal counter is bypassed */
  value?: number;
  /** Minimum digits to render (enables leading zeros) */
  minDigits?: number;
}

export const AnimatedCounter = ({
  start = 0,
  end = 0,
  duration,
  className,
  fontSize = 30,
  value: controlledValue,
  minDigits = 1,
  ...rest
}: AnimatedCounterProps) => {
  const [internalValue, setInternalValue] = useState(start);
  const displayValue =
    controlledValue !== undefined ? controlledValue : internalValue;
  const height = fontSize * ROW_HEIGHT_RATIO;

  useEffect(() => {
    if (controlledValue !== undefined) return;
    const range = Math.max(end - start, 1);
    const interval = setInterval(
      () => {
        if (internalValue < end) {
          setInternalValue((prev) => prev + 1);
        }
      },
      ((duration ?? end) / range) * 1000
    );

    return () => clearInterval(interval);
  }, [internalValue, controlledValue, duration, end, start]);

  return (
    <div
      style={{ fontSize }}
      {...rest}
      className={cn(
        "flex overflow-hidden rounded-[min(4px,var(--radius))] px-2 leading-none font-bold ",
        className
      )}
    >
      <span className="sr-only">
        {String(displayValue).padStart(minDigits, "0")}
      </span>
      <span aria-hidden="true" className="flex">
        {(displayValue >= 100000 || minDigits >= 6) && (
          <Digit place={100000} value={displayValue} height={height} />
        )}
        {(displayValue >= 10000 || minDigits >= 5) && (
          <Digit place={10000} value={displayValue} height={height} />
        )}
        {(displayValue >= 1000 || minDigits >= 4) && (
          <Digit place={1000} value={displayValue} height={height} />
        )}
        {(displayValue >= 100 || minDigits >= 3) && (
          <Digit place={100} value={displayValue} height={height} />
        )}
        {(displayValue >= 10 || minDigits >= 2) && (
          <Digit place={10} value={displayValue} height={height} />
        )}
        <Digit place={1} value={displayValue} height={height} />
      </span>
    </div>
  );
};

function Digit({
  place,
  value,
  height,
}: {
  place: number;
  value: number;
  height: number;
}) {
  const valueRoundedToPlace = Math.floor(value / place);
  const animatedValue = useSpring(valueRoundedToPlace);

  useEffect(() => {
    animatedValue.set(valueRoundedToPlace);
  }, [animatedValue, valueRoundedToPlace]);

  return (
    <div style={{ height }} className="relative w-[1ch] tabular-nums">
      {[...Array(10)].map((_, i) => (
        <Number key={i} mv={animatedValue} number={i} height={height} />
      ))}
    </div>
  );
}

function Number({
  mv,
  number,
  height,
}: {
  mv: MotionValue;
  number: number;
  height: number;
}) {
  const y = useTransform(mv, (latest) => {
    const placeValue = latest % 10;
    const offset = (10 + number - placeValue) % 10;

    let memo = offset * height;

    if (offset > 5) {
      memo -= 10 * height;
    }

    return memo;
  });

  return (
    <motion.span
      style={{ y }}
      className="absolute inset-0 flex items-center justify-center"
    >
      {number}
    </motion.span>
  );
}
