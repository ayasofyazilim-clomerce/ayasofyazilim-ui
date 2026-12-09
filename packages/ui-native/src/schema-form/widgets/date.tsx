/**
 * `date` and `date-time`, stored as the web widgets store them: a `date` is
 * the calendar day "YYYY-MM-DD" (read and written as local days, so no zone
 * shifts it), a `date-time` is `Date#toISOString()`.
 *
 * The picker is `@react-native-community/datetimepicker`, an OPTIONAL peer
 * (Expo bundles it; apps on other stacks may not have it). Without it the
 * widget is a text input that takes the same stored string: type the value
 * (`YYYY-MM-DD`, or an ISO date-time), and the form's `format` validation
 * reports a wrong one on submit.
 *
 * With the picker: Android shows its dialog (a date, then a time for
 * date-time); iOS shows the spinner inline until "Done" (`ui:options.labels.done`).
 * `formatMinimum` / `formatMaximum` bound the picker, and a cleared value
 * stores `ui:emptyValue`.
 */
import {
  TranslatableString,
  type WidgetProps,
} from "@rjsf/utils";
import { useState, type ComponentType } from "react";
import { Platform, Pressable, View } from "react-native";
import { Button } from "../primitives/button";
import { Input } from "../primitives/input";
import { Text } from "../primitives/text";

export type DateTimePickerEvent = {
  type: "set" | "dismissed" | "neutralButtonPressed";
};

type DateTimePickerProps = {
  value: Date;
  mode?: "date" | "time" | "datetime";
  display?: "default" | "spinner" | "inline" | "compact";
  onChange?: (event: DateTimePickerEvent, date?: Date) => void;
  minimumDate?: Date;
  maximumDate?: Date;
};

type PickerComponent = ComponentType<DateTimePickerProps>;

/**
 * The optional peer, or null. Expo's Metro config allows an optional
 * `require` inside a `try` block (`allowOptionalDependencies`), so a missing
 * module is a runtime null here, not a bundling error.
 */
export function loadDateTimePicker(): PickerComponent | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require("@react-native-community/datetimepicker") as {
      default?: PickerComponent;
    };
    return mod.default ?? null;
  } catch {
    return null;
  }
}

const CALENDAR_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

const pad = (n: number) => String(n).padStart(2, "0");

/** The local calendar day as "YYYY-MM-DD". */
export function toCalendarDay(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** A stored value as a Date: a calendar day is local midnight; anything else is parsed as an instant. */
export function parseStored(value: unknown, time: boolean): Date | undefined {
  if (typeof value !== "string" || value === "") return undefined;
  const day = time ? null : CALENDAR_DAY.exec(value);
  const date = day
    ? new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3]))
    : new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

/** What the widget shows: the day, or the local day and time. */
export function formatForDisplay(date: Date, time: boolean): string {
  const day = toCalendarDay(date);
  return time ? `${day} ${pad(date.getHours())}:${pad(date.getMinutes())}` : day;
}

/** The stored string for a picked date (a day, or an ISO instant). */
export function toStored(date: Date, time: boolean): string {
  return time ? date.toISOString() : toCalendarDay(date);
}

function labelledBy(id: string, label: string, hideLabel?: boolean) {
  return hideLabel || !label
    ? { accessibilityLabel: label || undefined }
    : { "aria-labelledby": `${id}_label` };
}

function lockedOf(props: WidgetProps) {
  return Boolean(props.disabled || props.readonly);
}

/** Without the picker: the stored string typed by hand. */
function TypedDateField(props: WidgetProps & { time: boolean }) {
  const { id, value, onChange, options, label, hideLabel, placeholder, rawErrors = [], time } = props;
  const hint = time ? "YYYY-MM-DDTHH:mm:ss.sssZ" : "YYYY-MM-DD";
  return (
    <Input
      testID={id}
      {...labelledBy(id, label, hideLabel)}
      invalid={rawErrors.length > 0}
      value={typeof value === "string" ? value : ""}
      placeholder={placeholder || hint}
      editable={!lockedOf(props)}
      autoCapitalize="none"
      autoCorrect={false}
      onChangeText={(text) => onChange(text === "" ? options.emptyValue : text)}
      onBlur={() => props.onBlur(id, value)}
      onFocus={() => props.onFocus(id, value)}
    />
  );
}

type Stage = "date" | "time";

/** With the picker: a field that opens it, with a clear button for an optional value. */
function PickerDateField({
  props,
  Picker,
}: {
  props: WidgetProps & { time: boolean };
  Picker: PickerComponent;
}) {
  const { id, value, onChange, options, label, placeholder, schema, registry, required, time, rawErrors = [] } = props;
  const locked = lockedOf(props);
  const [open, setOpen] = useState(false);
  // date-time on Android: the day is picked first, then the time
  const [stage, setStage] = useState<Stage>("date");
  const [day, setDay] = useState<Date | undefined>(undefined);
  const current = parseStored(value, time);
  const minimumDate = parseStored(schema.formatMinimum, time);
  const maximumDate = parseStored(schema.formatMaximum, time);
  const isIOS = Platform.OS === "ios";
  const seed = current ?? new Date();

  const commit = (date: Date) => {
    onChange(toStored(date, time));
    setOpen(false);
    setStage("date");
    setDay(undefined);
  };

  const onAndroid = (event: DateTimePickerEvent, picked?: Date) => {
    if (event.type !== "set" || !picked) {
      setOpen(false);
      setStage("date");
      setDay(undefined);
      return;
    }
    if (time && stage === "date") {
      setDay(picked);
      setStage("time");
      return;
    }
    if (time && day) {
      commit(
        new Date(day.getFullYear(), day.getMonth(), day.getDate(), picked.getHours(), picked.getMinutes())
      );
      return;
    }
    commit(picked);
  };

  const onIOS = (event: DateTimePickerEvent, picked?: Date) => {
    if (event.type === "set" && picked) onChange(toStored(picked, time));
  };

  const shown = current ? formatForDisplay(current, time) : "";
  return (
    <View className="gap-2">
      <Pressable
        testID={id}
        accessibilityRole="button"
        accessibilityLabel={label || undefined}
        disabled={locked}
        onPress={() => setOpen(true)}
        className={
          "h-10 w-full flex-row items-center justify-between rounded-md border border-input bg-background px-3 dark:bg-input/30" +
          (rawErrors.length > 0 ? " border-destructive" : "") +
          (locked ? " opacity-50" : "")
        }
      >
        <Text className={shown ? "text-base text-foreground" : "text-base text-muted-foreground"}>
          {shown || placeholder || (time ? "YYYY-MM-DD HH:mm" : "YYYY-MM-DD")}
        </Text>
      </Pressable>
      {current && !required && !locked ? (
        <View className="flex-row justify-end">
          <Button
            testID={`${id}__clear`}
            variant="outline"
            size="sm"
            onPress={() => onChange(options.emptyValue)}
          >
            <Text>{registry.translateString(TranslatableString.ClearButton)}</Text>
          </Button>
        </View>
      ) : null}
      {open && isIOS ? (
        <View className="gap-2">
          <Picker
            value={seed}
            mode={time ? "datetime" : "date"}
            display="spinner"
            onChange={onIOS}
            minimumDate={minimumDate}
            maximumDate={maximumDate}
          />
          <Button testID={`${id}__done`} variant="outline" onPress={() => setOpen(false)}>
            <Text>{(options.labels as { done?: string } | undefined)?.done ?? "Done"}</Text>
          </Button>
        </View>
      ) : null}
      {open && !isIOS ? (
        <Picker
          value={stage === "time" && day ? day : seed}
          mode={stage}
          onChange={onAndroid}
          minimumDate={minimumDate}
          maximumDate={maximumDate}
        />
      ) : null}
    </View>
  );
}

function DateField(props: WidgetProps & { time: boolean }) {
  const Picker = loadDateTimePicker();
  return Picker ? (
    <PickerDateField props={props} Picker={Picker} />
  ) : (
    <TypedDateField {...props} />
  );
}

export function DateWidget(props: WidgetProps) {
  return <DateField {...props} time={false} />;
}

export function DateTimeWidget(props: WidgetProps) {
  return <DateField {...props} time />;
}
