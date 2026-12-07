// Installs the example's own dependencies, then packs schema-form-core and
// ui-native from this checkout (build them first: `pnpm build` at the
// repository root) into .tarballs/ the way they are published, and installs
// those with npm, as an app would.
import { execSync } from "node:child_process";
import { mkdirSync, readdirSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(here, ".tarballs");
const run = (command, cwd) => execSync(command, { cwd, stdio: "inherit" });

run("npm install --no-package-lock", here);
rmSync(out, { recursive: true, force: true });
mkdirSync(out);
for (const pkg of ["schema-form-core", "ui-native"]) {
  run(`pnpm pack --pack-destination "${out}"`, resolve(here, "..", "..", pkg));
}
const tarballs = readdirSync(out).map((name) => `".tarballs/${name}"`);
run(`npm install --no-save --no-package-lock ${tarballs.join(" ")}`, here);
