/**
 * SchemaForm's platform-free core: the behaviour every platform's SchemaForm
 * shares on top of RJSF. No DOM, no React Native, no styling; see
 * docs/plans/2026-12-03-schema-form-react-native.md (step 2) and the guard in
 * src/test/schema-form-core-is-platform-free.test.ts.
 */
export {
  DEFAULT_FORM_STATE_BEHAVIOR,
  LEGACY_STRIP_SCHEMA_KEYS,
  useSchemaForm,
  type SchemaFormCoreFormProps,
} from "./use-schema-form";
export type { SchemaFormCoreProps } from "../types";
export * from "../utils/schema-dependency";
export * from "../utils/schemas";
export * from "../utils/validation";
