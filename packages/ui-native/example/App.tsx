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
    newsletter: { type: "boolean", title: "Newsletter" },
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
  newsletter: { "ui:widget": "switch" },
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
  const [submitted, setSubmitted] = useState<string>("");
  return (
    <View className="flex-1 bg-background">
      <StatusBar style={colorScheme === "dark" ? "light" : "dark"} />
      <ScrollView contentContainerClassName="gap-4 p-6 pt-14">
        <View className="flex-row gap-2">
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
        </View>
        <Text testID="scheme" className="text-xs text-muted-foreground">
          {`nativewind: ${colorScheme} · system: ${Appearance.getColorScheme()}`}
        </Text>
        <NativeSchemaForm
          // RJSF builds its registry (and translateString) once; remount to switch
          key={ownLabels ? "own" : "default"}
          schema={schema}
          // the submit text is not a translatable string: it comes from uiSchema
          uiSchema={
            ownLabels
              ? { ...uiSchema, "ui:submitButtonOptions": { submitText: "Gönder" } }
              : uiSchema
          }
          formData={{ contacts: [{ phone: "" }, { phone: "" }] }}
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
