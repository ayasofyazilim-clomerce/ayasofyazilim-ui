// Loads both builds (ESM and CommonJS) the way consumers do and checks that
// the exports work, so a broken build fails `pnpm build` rather than an app.
import { createRequire } from "node:module";
import process from "node:process";

const require = createRequire(import.meta.url);
const schema = {
  type: "object",
  required: ["a"],
  properties: { a: { type: "string", minLength: 2 } },
};

function check(label, mod) {
  const problems = [];
  if (typeof mod.useSchemaForm !== "function") problems.push("useSchemaForm is not a function");
  if (typeof mod.defaultValidator?.validateFormData !== "function") {
    problems.push("defaultValidator.validateFormData is not a function");
  } else {
    const missing = mod.defaultValidator.validateFormData({}, schema).errors.length;
    const short = mod.defaultValidator.validateFormData({ a: "x" }, schema).errors.length;
    const ok = mod.defaultValidator.validateFormData({ a: "xy" }, schema).errors.length;
    if (missing !== 1 || short !== 1 || ok !== 0) {
      problems.push(`validation gave ${missing}/${short}/${ok} errors, expected 1/1/0`);
    }
  }
  if (mod.createSchemaWithFilters({ schema, filter: { type: "exclude", keys: ["a"] } }).properties.a) {
    problems.push("createSchemaWithFilters did not exclude");
  }
  if (problems.length) {
    console.error(`dist check (${label}):\n  - ${problems.join("\n  - ")}`);
    process.exit(1);
  }
}

check("cjs", require("../dist/index.cjs"));
check("esm", await import("../dist/index.js"));
console.log("dist check: ok (esm, cjs)");
