/**
 * @jest-environment node
 */
import { readFileSync } from "fs";
import path from "path";

/*
 * Radix keeps its stack of layers (dialogs, popovers, menus) in module state of `@radix-ui/react-dismissable-layer`, and
 * focus traps in `@radix-ui/react-focus-scope`. Two copies of such a package do not know each other's layers: a popover
 * in a dialog closes the dialog with it, Escape reaches both, and the two focus traps pull focus from each other.
 *
 * The library takes Radix from the umbrella `radix-ui`, which pins its packages exactly, and from direct `@radix-ui/*`
 * packages with caret ranges; `vaul`, `cmdk` and `@rjsf/shadcn` bring `@radix-ui/*` packages of their own. A bump of one
 * of them alone (the umbrella, say) can leave the others on older versions of the same packages. This test reads the
 * lockfile and fails when that happens.
 */

const ROOT = path.join(__dirname, "..", "..");
const UMBRELLA = "radix-ui";
const RADIX = /^@radix-ui\//;
/** Packages that bring `@radix-ui/*` packages of their own. */
const DEPENDENTS = ["vaul", "cmdk", "@rjsf/shadcn"];
const FIX = "Run `pnpm dedupe`, or bump `radix-ui` and the direct `@radix-ui/*` packages together.";

interface Lockfile {
  /** The root importer's dependencies of every kind: name to version (with peers). */
  root: Map<string, string>;
  /** Every package's versions, from the keys of `packages` and `snapshots` (peers left out). */
  versions: Map<string, Set<string>>;
  /** Each snapshot's dependencies: snapshot key to name to version (with peers). */
  snapshots: Map<string, Map<string, string>>;
}

const unquote = (text: string) => text.trim().replace(/^'(.*)'$/, "$1");
/** `1.3.1(@types/react@19.3.0)(react@19.3.1)` without its peers: `1.3.1`. */
const withoutPeers = (version: string) => version.replace(/\(.*$/, "");

/** `@radix-ui/react-dialog@1.3.1(…)` as its name and its version without peers. */
function splitKey(key: string): { name: string; version: string } {
  const bare = withoutPeers(key);
  const at = bare.lastIndexOf("@");
  return { name: bare.slice(0, at), version: bare.slice(at + 1) };
}

/** Reads what the checks need from a `pnpm-lock.yaml` (version 9): a few fixed levels of indentation, no YAML library. */
function readLockfile(text: string): Lockfile {
  const lock: Lockfile = { root: new Map(), versions: new Map(), snapshots: new Map() };
  let section = "";
  let importer = "";
  let dependency = "";
  let snapshot: Map<string, string> | null = null;
  let inDependencies = false;
  for (const line of text.split(/\r?\n/)) {
    if (line.trim() === "") continue;
    const indent = line.length - line.trimStart().length;
    const content = line.trim();
    if (indent === 0) {
      section = content.replace(/:$/, "");
      continue;
    }
    if (section === "importers") {
      if (indent === 2) importer = unquote(content.replace(/:$/, ""));
      else if (indent === 6) dependency = unquote(content.replace(/:$/, ""));
      else if (indent === 8 && importer === "." && content.startsWith("version:")) {
        lock.root.set(dependency, content.slice("version:".length).trim());
      }
    } else if (section === "packages" || section === "snapshots") {
      if (indent === 2) {
        const key = unquote(content.replace(/:$/, ""));
        const { name, version } = splitKey(key);
        if (!lock.versions.has(name)) lock.versions.set(name, new Set());
        lock.versions.get(name)?.add(version);
        if (section === "snapshots") {
          snapshot = new Map();
          lock.snapshots.set(key, snapshot);
        }
      } else if (section === "snapshots" && indent === 4) {
        inDependencies = content === "dependencies:" || content === "optionalDependencies:";
      } else if (section === "snapshots" && indent === 6 && inDependencies && snapshot) {
        const colon = content.indexOf(": ");
        if (colon > 0) snapshot.set(unquote(content.slice(0, colon)), content.slice(colon + 2).trim());
      }
    }
  }
  return lock;
}

/** What is wrong with how a lockfile resolves Radix, one sentence each; empty when nothing is. */
function radixProblems(text: string): string[] {
  const lock = readLockfile(text);
  const problems: string[] = [];

  for (const [name, versions] of lock.versions) {
    if (RADIX.test(name) && versions.size > 1) {
      problems.push(`${name} resolves to ${[...versions].sort().join(" and ")}: one copy of Radix is two. ${FIX}`);
    }
  }

  const umbrellaVersion = lock.root.get(UMBRELLA);
  const pins = umbrellaVersion ? lock.snapshots.get(`${UMBRELLA}@${umbrellaVersion}`) : undefined;
  if (!pins) {
    problems.push(`The lockfile has no locked \`${UMBRELLA}\` for the library: the checks against what it pins cannot run.`);
    return problems;
  }
  const pinned = (name: string) => {
    const version = pins.get(name);
    return version === undefined ? undefined : withoutPeers(version);
  };

  for (const [name, version] of lock.root) {
    const pin = pinned(name);
    if (RADIX.test(name) && pin !== undefined && withoutPeers(version) !== pin) {
      problems.push(`${name} is ${withoutPeers(version)} in the library, but \`${UMBRELLA}\` pins ${pin}. ${FIX}`);
    }
  }

  for (const [key, dependencies] of lock.snapshots) {
    const { name: owner, version: ownerVersion } = splitKey(key);
    if (!DEPENDENTS.includes(owner)) continue;
    for (const [name, version] of dependencies) {
      const pin = pinned(name);
      if (RADIX.test(name) && pin !== undefined && withoutPeers(version) !== pin) {
        problems.push(
          `${owner}@${ownerVersion} takes ${name} ${withoutPeers(version)}, but \`${UMBRELLA}\` pins ${pin}. ${FIX}`
        );
      }
    }
  }
  return problems;
}

const LOCKFILE = readFileSync(path.join(ROOT, "pnpm-lock.yaml"), "utf8");

/** The lockfile with one part changed; fails when the part is not there, so a fixture cannot go stale unseen. */
function edited(text: string, from: RegExp, to: (match: string) => string): string {
  const match = from.exec(text);
  if (!match) throw new Error(`the lockfile has nothing like ${from}`);
  return text.slice(0, match.index) + to(match[0]) + text.slice(match.index + match[0].length);
}

describe("one copy of each Radix package in the lockfile", () => {
  it("reads the lockfile: the umbrella, the direct packages and the packages that bring their own", () => {
    const lock = readLockfile(LOCKFILE);
    expect(lock.root.get(UMBRELLA)).toBeDefined();
    expect([...lock.root.keys()].filter((name) => RADIX.test(name)).length).toBeGreaterThan(20);
    for (const dependent of DEPENDENTS) {
      expect([...lock.snapshots.keys()].some((key) => splitKey(key).name === dependent)).toBe(true);
    }
    expect(lock.versions.get("@radix-ui/react-dismissable-layer")?.size).toBeGreaterThan(0);
  });

  it("has one version of each, the one the umbrella pins", () => {
    expect(radixProblems(LOCKFILE)).toEqual([]);
  });

  it("allows the same version under other peers (the native package's React)", () => {
    const dialog = /^ {2}'@radix-ui\/react-dialog@\d[^(']*\([^\n]*\)':$/m;
    const text = edited(LOCKFILE, /^snapshots:\n/m, (line) => {
      const key = dialog.exec(LOCKFILE)?.[0] ?? "";
      return `${line}\n${key.replace(/react@19\.\d+\.\d+/g, "react@19.0.0")}\n    dependencies:\n      react: 19.0.0\n`;
    });
    expect(radixProblems(text)).toEqual([]);
  });

  it("would catch a second version of the package that keeps the stack of layers", () => {
    // A dialog left on an older dismissable layer, as a bump of the umbrella alone would leave it.
    const dialogSnapshot = /^snapshots:\n[\s\S]*?^ {2}'@radix-ui\/react-dialog@[^\n]*:\n(?: {4,}[^\n]*\n)*/m;
    const text = edited(
      edited(LOCKFILE, dialogSnapshot, (block) =>
        block.replace(/('@radix-ui\/react-dismissable-layer': )\d+\.\d+\.\d+/, "$11.0.0")
      ),
      /^packages:\n/m,
      (line) => `${line}\n  '@radix-ui/react-dismissable-layer@1.0.0':\n    resolution: {integrity: sha512-x}\n`
    );
    expect(radixProblems(text)).toEqual([
      expect.stringMatching(/^@radix-ui\/react-dismissable-layer resolves to 1\.0\.0 and \d+\.\d+\.\d+: .*pnpm dedupe/),
    ]);
  });

  it("would catch a direct package that is not the version the umbrella pins", () => {
    const direct = /^ {6}'@radix-ui\/react-dialog':\n {8}specifier: [^\n]*\n {8}version: \d+\.\d+\.\d+/m;
    const problems = radixProblems(edited(LOCKFILE, direct, (match) => match.replace(/\d+\.\d+\.\d+$/, "1.0.0")));
    expect(problems).toContainEqual(
      expect.stringMatching(/^@radix-ui\/react-dialog is 1\.0\.0 in the library, but `radix-ui` pins \d+\.\d+\.\d+\. /)
    );
  });

  it.each(DEPENDENTS)("would catch %s on another version of a Radix package than the umbrella pins", (dependent) => {
    const escaped = dependent.replace(/[/@]/g, (c) => `\\${c}`);
    const block = new RegExp(`^snapshots:\\n[\\s\\S]*?^ {2}'?${escaped}@[^\\n]*:\\n(?: {4,}[^\\n]*\\n)*`, "m");
    const problems = radixProblems(
      edited(LOCKFILE, block, (text) =>
        text.replace(/(\n {6}'@radix-ui\/react-[a-z-]+': )\d+\.\d+\.\d+(?![\s\S]*\n {2}\S)/, "$10.0.1")
      )
    );
    expect(problems).toContainEqual(
      expect.stringMatching(new RegExp(`^${escaped}@\\S+ takes @radix-ui/react-[a-z-]+ 0\\.0\\.1, but \`radix-ui\` pins `))
    );
  });
});
