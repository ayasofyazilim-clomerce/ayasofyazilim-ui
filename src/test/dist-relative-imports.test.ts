/**
 * @jest-environment node
 */
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

/**
 * Node's ESM loader adds no file extension, so a dist module that imports
 * `./sibling` fails there with ERR_MODULE_NOT_FOUND, and with it every server
 * that loads the package from node_modules instead of bundling it. The repo's
 * own build config and dist check run here on a small package.
 */
const ROOT = join(__dirname, "..", "..");
// Inside the repo, so the copied dist check finds `typescript`.
const CACHE = join(ROOT, "node_modules", ".cache");

const FILES = {
  "package.json": JSON.stringify({ type: "module" }),
  "postcss.config.mjs": "export default {};\n",
  "src/lib/entry.tsx": `"use client";
import { sibling } from "./sibling";
import { type Folder, folder } from "./folder";
import type { OnlyAType } from "./only-a-type";
import "./side-effect";
export * from "../hooks/star";
export { named } from "../hooks/named";
export const text = 'import "./sibling"'; // from "./sibling"
export const lazy = () => import("./folder/lazy").then((m) => m.lazy);
export const used: [Folder, OnlyAType] = [folder, sibling];
`,
  "src/lib/sibling.ts": `import "./styles.css";\nexport const sibling = "sibling";\n`,
  "src/lib/styles.css": "",
  "src/lib/side-effect.ts": `import data from "./data.json";
(globalThis as Record<string, unknown>).data = data;
`,
  "src/lib/data.json": "{}",
  "src/lib/only-a-type.ts": "export type OnlyAType = string;\n",
  "src/lib/folder/index.ts": `export type Folder = string;\nexport const folder = "folder";\n`,
  "src/lib/folder/lazy.tsx": `import { folder } from ".";\nexport const lazy = folder + " lazy";\n`,
  "src/hooks/star.ts": `export { folder as star } from "../lib/folder/";\n`,
  "src/hooks/named.ts": `export const named = "named";\n`,
};

// Every test starts Node processes, which are slow on a busy machine.
jest.setTimeout(60_000);

let dir: string;

function write(files: Record<string, string>) {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
}

const dist = (name: string) => readFileSync(join(dir, "dist", name), "utf8");

function node(...args: string[]) {
  const run = spawnSync(process.execPath, args, { cwd: dir, encoding: "utf8" });
  return { status: run.status, output: run.stdout + run.stderr };
}

beforeAll(() => {
  mkdirSync(CACHE, { recursive: true });
  dir = mkdtempSync(join(CACHE, "dist-relative-imports-"));
  write(FILES);
  mkdirSync(join(dir, "scripts"));
  for (const name of ["exports.mjs", "relative-imports.mjs"]) {
    copyFileSync(join(ROOT, "scripts", name), join(dir, "scripts", name));
  }
  const build = node(
    join(ROOT, "node_modules", "tsup", "dist", "cli-default.js"),
    "--config",
    join(ROOT, "tsup.config.ts"),
  );
  if (build.status !== 0) throw new Error(build.output);
}, 120_000);

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("relative imports in dist", () => {
  it("name the file for every kind of import", () => {
    const code = dist("lib/entry.js");
    expect(code).toMatch(/^"use client";/);
    expect(code).toContain('from "./sibling.js"');
    expect(code).toContain('from "./folder/index.js"');
    expect(code).toContain('import "./side-effect.js"');
    expect(code).toContain('from "../hooks/star.js"');
    expect(code).toContain('from "../hooks/named.js"');
    expect(code).toContain('import("./folder/lazy.js")');
    expect(dist("lib/folder/lazy.js")).toContain('from "./index.js"');
    expect(dist("hooks/star.js")).toContain('from "../lib/folder/index.js"');
  });

  it("stay as they are when they name a file, and in plain text", () => {
    expect(dist("lib/sibling.js")).toContain('import "./styles.css"');
    expect(dist("lib/side-effect.js")).toContain('from "./data.json"');
    expect(dist("lib/entry.js")).toContain(`'import "./sibling"'`);
  });

  it("load in Node", () => {
    // Node loads neither CSS nor a bare JSON import; that is not under test.
    write({
      "dist/lib/sibling.js": dist("lib/sibling.js").replace(/.*\.css.*/, ""),
      "dist/lib/side-effect.js": "",
      "load.mjs": `const m = await import("./dist/lib/entry.js");
console.log(JSON.stringify([m.used, m.star, m.named, await m.lazy()]));`,
    });
    expect(node("load.mjs").output.trim()).toBe(
      '[["folder","sibling"],"folder","named","folder lazy"]',
    );
  });

  it("name the file in declarations too", () => {
    write({
      "dist/lib/sibling.d.ts": "export type Sibling = string;\n",
      "dist/lib/folder/index.d.ts": "export type Folder = string;\n",
      "dist/lib/entry.d.ts": `import type { Sibling } from "./sibling";
export { type Folder } from "./folder";
export declare const lazy: () => Promise<import("./folder").Folder | Sibling>;
`,
    });
    expect(node("scripts/exports.mjs", "--dist").output).toContain("ok");
    const code = dist("lib/entry.d.ts");
    expect(code).toContain('from "./sibling.js"');
    expect(code).toContain('from "./folder/index.js"');
    expect(code).toContain('import("./folder/index.js").Folder');
  });

  it("leave the exports check runnable without an install", () => {
    // CI does that for a docs-only change. No node_modules above this folder.
    const bare = mkdtempSync(join(tmpdir(), "exports-check-"));
    try {
      for (const name of ["aria", "components", "custom", "hooks", "lib"]) {
        mkdirSync(join(bare, "src", name), { recursive: true });
      }
      mkdirSync(join(bare, "src", "styles"));
      mkdirSync(join(bare, "docs"));
      mkdirSync(join(bare, "scripts"));
      writeFileSync(join(bare, "package.json"), "{}");
      writeFileSync(join(bare, "postcss.config.mjs"), "");
      writeFileSync(join(bare, "src", "styles", "globals.css"), "");
      const script = join(bare, "scripts", "exports.mjs");
      copyFileSync(join(ROOT, "scripts", "exports.mjs"), script);
      node(script);
      expect(node(script, "--check").output).toContain("ok");
    } finally {
      rmSync(bare, { recursive: true, force: true });
    }
  });

  it("fail the dist check without an extension", () => {
    expect(node("scripts/exports.mjs", "--dist").output).toContain("ok");
    write({
      "dist/lib/bad.js": 'import "./sibling";\nexport * from "./folder";\n',
      "dist/lib/bad.d.ts": 'export * from "./gone";\n',
    });
    const check = node("scripts/exports.mjs", "--dist");
    expect(check.status).toBe(1);
    expect(check.output).toContain('dist/lib/bad.js imports "./sibling"');
    expect(check.output).toContain('dist/lib/bad.js imports "./folder"');
    expect(check.output).toContain('dist/lib/bad.d.ts imports "./gone"');
    expect(check.output).toContain("does not name a file in dist");
    rmSync(join(dir, "dist/lib/bad.js"));
    rmSync(join(dir, "dist/lib/bad.d.ts"));
  });

  it("are not looked for in comments and strings by the dist check", () => {
    const example = `/**
 * import { Dialog } from "radix-ui";
 * import { gone } from "./gone";
 * const lazy = import("not-installed");
 */
`;
    write({
      "dist/lib/example.js": `${example}export const text = \`
import { Dialog } from "radix-ui";
import "./gone";
\`;
`,
      "dist/lib/example.d.ts": `${example}export declare const text: string;\n`,
    });
    const check = node("scripts/exports.mjs", "--dist");
    expect(check.output).toContain("ok");
    expect(check.status).toBe(0);
  });

  it.each([
    ["the root of radix-ui", "js", 'export { Dialog } from "radix-ui";', 'imports "radix-ui", which loads every primitive'],
    ["an undeclared package", "js", 'export const lazy = () => import("gone/sub");', 'imports "gone", which is not a dependency or peer'],
    ["an undeclared require", "js", 'export const old = require("gone");', 'imports "gone", which is not a dependency or peer'],
    ["undeclared types", "d.ts", '/// <reference types="gone" />\nexport {};', 'imports "gone", which is not a dependency or peer'],
  ])("fail the dist check for %s", (_, extension, code, message) => {
    const name = `dist/lib/package.${extension}`;
    write({ [name]: `${code}\n` });
    try {
      const check = node("scripts/exports.mjs", "--dist");
      expect(check.status).toBe(1);
      expect(check.output).toContain(`${name} ${message}`);
    } finally {
      rmSync(join(dir, name));
    }
  });
});
