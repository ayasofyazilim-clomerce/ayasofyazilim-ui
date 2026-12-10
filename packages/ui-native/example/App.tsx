/**
 * Renders a form through @ayasofyazilim-clomerce/ui-native, installed from
 * the packed tarballs (`npm run tarballs`), to check on a device what Jest
 * cannot: NativeWind styles from node_modules, the app's tokens in light and
 * dark, the keyboard, and labels passed in through RJSF's translateString.
 */
import { NativeSchemaForm } from "@ayasofyazilim-clomerce/ui-native/schema-form";
import {
  TranslatableString,
  englishStringTranslator,
  type RJSFSchema,
} from "@rjsf/utils";
import { PortalHost } from "@rn-primitives/portal";
import { StatusBar } from "expo-status-bar";
import { useColorScheme } from "nativewind";
import { useState } from "react";
import { Appearance, Pressable, ScrollView, Text, View } from "react-native";

const schema: RJSFSchema = {
  type: "object",
  required: ["name", "email"],
  properties: {
    name: { type: "string", title: "Name", minLength: 2 },
    email: { type: "string", title: "Email", format: "email" },
    password: { type: "string", title: "Password" },
    age: { type: "integer", title: "Age" },
    notes: { type: "string", title: "Notes" },
    plan: { type: "string", title: "Plan", enum: ["free", "pro", "team"] },
    tier: { type: "string", title: "Tier", enum: ["basic", "plus", "max"] },
    channels: {
      type: "array",
      title: "Channels",
      uniqueItems: true,
      items: { type: "string", enum: ["email", "sms", "push"] },
    },
    start: { type: "string", title: "Start day", format: "date" },
    remind: { type: "string", title: "Reminder", format: "date-time" },
    newsletter: { type: "boolean", title: "Newsletter" },
    terms: { type: "boolean", title: "I accept the terms" },
    address: {
      type: "object",
      title: "Address",
      properties: {
        street: { type: "string", title: "Street" },
        city: { type: "string", title: "City" },
        zip: { type: "string", title: "ZIP" },
      },
    },
    lines: {
      type: "array",
      title: "Order lines",
      items: {
        type: "object",
        properties: {
          sku: { type: "string", title: "SKU", minLength: 3 },
          description: { type: "string", title: "Description" },
          qty: { type: "integer", title: "Qty" },
          price: { type: "number", title: "Unit price" },
          gift: { type: "boolean", title: "Gift" },
        },
      },
    },
    contacts: {
      type: "array",
      title: "Contacts",
      items: {
        type: "object",
        properties: { phone: { type: "string", title: "Phone" } },
      },
    },
  },
};

const uiSchema = {
  name: { "ui:placeholder": "Jane Doe" },
  email: { "ui:placeholder": "jane@example.com" },
  password: { "ui:widget": "password" },
  age: { "ui:widget": "updown" },
  notes: { "ui:widget": "textarea", "ui:placeholder": "Anything else" },
  plan: { "ui:enumNames": ["Free", "Pro", "Team"] },
  tier: { "ui:widget": "radio", "ui:enumNames": ["Basic", "Plus", "Max"] },
  channels: { "ui:widget": "checkboxes" },
  start: { "ui:widget": "date" },
  remind: { "ui:widget": "date-time" },
  newsletter: { "ui:widget": "switch" },
  address: {
    "ui:field": "LayoutGridField",
    "ui:layoutGrid": {
      "ui:row": {
        children: [
          { "ui:col": { xs: 12, sm: 8, children: ["street"] } },
          { "ui:col": { xs: 12, sm: 4, children: ["zip"] } },
          { "ui:col": { xs: 12, children: ["city"] } },
        ],
      },
    },
  },
  lines: { "ui:options": { copyable: true } },
  contacts: {
    "ui:options": { copyable: true },
    items: { phone: { "ui:widget": "phone", "ui:placeholder": "+90 555 000 00 00" } },
  },
};

// "Labels passed in": an app's own strings for RJSF's translatable texts
const own: Partial<Record<TranslatableString, string>> = {
  [TranslatableString.AddItemButton]: "Kişi ekle",
  [TranslatableString.RemoveButton]: "Kaldır",
  [TranslatableString.MoveUpButton]: "Yukarı",
  [TranslatableString.MoveDownButton]: "Aşağı",
  [TranslatableString.CopyButton]: "Kopyala",
  [TranslatableString.ErrorsLabel]: "Hatalar",
};

function Toggle(props: { label: string; onPress: () => void; testID: string }) {
  return (
    <Pressable
      testID={props.testID}
      onPress={props.onPress}
      className="rounded-md border border-input bg-background px-3 py-2"
    >
      <Text className="text-sm text-foreground">{props.label}</Text>
    </Pressable>
  );
}

export default function App() {
  const { colorScheme, setColorScheme } = useColorScheme();
  const [ownLabels, setOwnLabels] = useState(false);
  const [table, setTable] = useState(true);
  const [submitted, setSubmitted] = useState<string>("");
  return (
    <View className="flex-1 bg-background">
      <StatusBar style={colorScheme === "dark" ? "light" : "dark"} />
      {/* the select's list opens here, above the form */}
      <PortalHost />
      <ScrollView contentContainerClassName="gap-4 p-6 pt-14">
        <View className="flex-row flex-wrap gap-2">
          <Toggle
            testID="toggle-theme"
            label={`Theme: ${colorScheme}`}
            onPress={() =>
              setColorScheme(colorScheme === "dark" ? "light" : "dark")
            }
          />
          <Toggle
            testID="toggle-labels"
            label={ownLabels ? "Labels: passed in" : "Labels: default"}
            onPress={() => setOwnLabels((v) => !v)}
          />
          <Toggle
            testID="toggle-table"
            label={table ? "Arrays: table" : "Arrays: cards"}
            onPress={() => setTable((v) => !v)}
          />
        </View>
        <Text testID="scheme" className="text-xs text-muted-foreground">
          {`nativewind: ${colorScheme} · system: ${Appearance.getColorScheme()}`}
        </Text>
        <NativeSchemaForm
          // RJSF builds its registry (and translateString) once; remount to switch
          key={`${ownLabels ? "own" : "default"}-${table ? "table" : "cards"}`}
          useTableForArrayFields={table}
          schema={schema}
          // the submit text is not a translatable string: it comes from uiSchema
          uiSchema={
            ownLabels
              ? { ...uiSchema, "ui:submitButtonOptions": { submitText: "Gönder" } }
              : uiSchema
          }
          formData={{
            // the first SKU is too short: submit shows the error in its cell
            lines: [
              { sku: "A1", description: "Cable", qty: 2, price: 4.5 },
              { sku: "B200", description: "Adapter", qty: 1, price: 12 },
            ],
            contacts: [{ phone: "" }, { phone: "" }],
          }}
          showErrorList="top"
          translateString={
            ownLabels
              ? (text, params) =>
                  own[text] ?? englishStringTranslator(text, params)
              : undefined
          }
          onSubmit={({ formData }) => setSubmitted(JSON.stringify(formData))}
          // without onError RJSF logs "Form validation failed" with console.error
          onError={() => setSubmitted("")}
        />
        {submitted ? (
          <Text testID="submitted" className="text-xs text-muted-foreground">
            {submitted}
          </Text>
        ) : null}
      </ScrollView>
    </View>
  );
}
