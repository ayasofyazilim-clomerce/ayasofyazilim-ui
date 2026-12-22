/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  countWhatsNewKinds,
  groupWhatsNew,
  latestWhatsNewVersion,
  unreadWhatsNew,
  WHATS_NEW_KINDS,
  WHATS_NEW_NEXT,
  type WhatsNewItem,
  type WhatsNewKind,
  type WhatsNewRelease,
} from "@ayasofyazilim-clomerce/ui/lib/whats-new";

/**
 * An app keeps its entries and releases in a typed file and calls these
 * helpers from its tests, scripts and server pages. Every export of a
 * "use client" module reaches a server component as a client reference, and
 * calling one throws, so they live in a module without the directive. Jest
 * ignores directives, so the last test reads the source.
 */
const SOURCE = join(__dirname, "..", "lib", "whats-new.ts");

/** An app's own data-only entry: more fields than the helpers need. */
type AppEntry = WhatsNewItem & { kind: WhatsNewKind; area: string };

const entry = (id: string, version: string, kind: WhatsNewKind): AppEntry => ({
  id,
  version,
  kind,
  area: "general",
});

const releases: readonly WhatsNewRelease[] = [
  { version: "0.3.0", date: "2026-12-18" },
  { version: "0.2.0", date: "2026-12-14" },
  { version: "0.1.0", date: "2026-12-11" },
];

describe("groupWhatsNew", () => {
  it("puts the unreleased entries first, then each release with its day, and skips empty ones", () => {
    const groups = groupWhatsNew(
      [
        entry("a", WHATS_NEW_NEXT, "new"),
        entry("b", "0.2.0", "fixed"),
        entry("c", "0.2.0", "new"),
        entry("d", "0.1.0", "improved"),
      ],
      releases,
    );
    expect(
      groups.map((group) => [
        group.version,
        group.date,
        group.entries.map((e) => e.id),
      ]),
    ).toEqual([
      ["next", undefined, ["a"]],
      ["0.2.0", "2026-12-14", ["b", "c"]],
      ["0.1.0", "2026-12-11", ["d"]],
    ]);
  });

  it("follows the releases as given, not the versions' string order or the entries' order", () => {
    // As strings "0.9.0" sorts after "0.10.0"; the entries name the versions
    // in another order again.
    const groups = groupWhatsNew(
      [
        entry("a", "0.9.0", "fixed"),
        entry("b", "0.2.0", "new"),
        entry("c", WHATS_NEW_NEXT, "new"),
        entry("d", "0.10.0", "improved"),
        entry("e", "0.9.0", "new"),
        entry("f", "1.0.0", "new"),
      ],
      [
        { version: "0.10.0", date: "2026-12-20" },
        { version: "0.9.0", date: "2026-12-10" },
        { version: "0.8.0", date: "2026-12-01" },
        { version: "0.2.0", date: "2026-11-01" },
      ],
    );
    expect(
      groups.map((group) => [
        group.version,
        group.date,
        group.entries.map((e) => e.id),
      ]),
    ).toEqual([
      ["next", undefined, ["c"]],
      ["0.10.0", "2026-12-20", ["d"]],
      ["0.9.0", "2026-12-10", ["a", "e"]],
      // 0.8.0 has no entries, and 1.0.0 is in no release.
      ["0.2.0", "2026-11-01", ["b"]],
    ]);
  });

  it("keeps the app's own entry type and drops an entry of an unknown version", () => {
    const groups = groupWhatsNew(
      [entry("a", "9.9.9", "new"), entry("b", "0.1.0", "new")],
      releases,
    );
    expect(groups).toHaveLength(1);
    // The app's extra field comes back typed.
    const area: string | undefined = groups[0]?.entries[0]?.area;
    expect(area).toBe("general");
    expect(groupWhatsNew([], releases)).toEqual([]);
  });
});

describe("countWhatsNewKinds", () => {
  it("counts each kind and skips an entry with none", () => {
    expect(
      countWhatsNewKinds([
        { kind: "new" },
        { kind: "new" },
        { kind: "fixed" },
        {},
      ]),
    ).toEqual({ new: 2, improved: 0, fixed: 1 });
    expect(WHATS_NEW_KINDS).toEqual(["new", "improved", "fixed"]);
  });

  it("skips a kind it does not know, as untyped JSON can carry", () => {
    const unknown = [{ kind: "removed" }, { kind: "toString" }] as unknown as {
      kind: WhatsNewKind;
    }[];
    expect(countWhatsNewKinds([{ kind: "new" }, ...unknown])).toEqual({
      new: 1,
      improved: 0,
      fixed: 0,
    });
  });
});

describe("latestWhatsNewVersion", () => {
  it("is the newest release with an entry, whatever is not yet released", () => {
    expect(
      latestWhatsNewVersion(
        [entry("a", WHATS_NEW_NEXT, "new"), entry("b", "0.2.0", "new")],
        releases,
      ),
    ).toBe("0.2.0");
    expect(
      latestWhatsNewVersion([entry("a", "0.3.0", "new")], releases),
    ).toBe("0.3.0");
  });

  it("is undefined when no release has an entry", () => {
    expect(
      latestWhatsNewVersion([entry("a", WHATS_NEW_NEXT, "new")], releases),
    ).toBeUndefined();
    expect(latestWhatsNewVersion([], [])).toBeUndefined();
  });
});

describe("unreadWhatsNew", () => {
  it("keeps the entries whose id is not read, in their order", () => {
    const entries = [
      entry("a", WHATS_NEW_NEXT, "new"),
      entry("b", "0.2.0", "new"),
      entry("c", "0.1.0", "new"),
    ];
    expect(unreadWhatsNew(entries, ["b"]).map((e) => e.id)).toEqual([
      "a",
      "c",
    ]);
    expect(unreadWhatsNew(entries, [])).toHaveLength(3);
    expect(unreadWhatsNew(entries, ["a", "b", "c", "gone"])).toEqual([]);
  });

  it("with the list's releases, counts only the entries the list shows", () => {
    const entries = [
      entry("a", "1.0.0", "new"),
      entry("b", WHATS_NEW_NEXT, "new"),
      // A typo in the version: the list leaves it out.
      entry("typo", "1.0.1", "fixed"),
    ];
    const listReleases = [{ version: "1.0.0", date: "2026-01-01" }];
    // What "Mark all as read" reports: the ids the list shows.
    const listed = groupWhatsNew(entries, listReleases).flatMap((group) =>
      group.entries.map((e) => e.id),
    );
    expect(listed).toEqual(["b", "a"]);
    expect(unreadWhatsNew(entries, listed, listReleases)).toEqual([]);
    expect(
      unreadWhatsNew(entries, [], listReleases).map((e) => e.id),
    ).toEqual(["a", "b"]);
    // Without the releases every entry counts, the one left out too.
    expect(unreadWhatsNew(entries, listed).map((e) => e.id)).toEqual([
      "typo",
    ]);
  });
});

describe("lib/whats-new on the server", () => {
  it("is not a client module and imports nothing at runtime", () => {
    expect(typeof window).toBe("undefined");
    const source = readFileSync(SOURCE, "utf8");
    expect(source).not.toMatch(/^\s*["']use client["']/m);
    expect(source).not.toMatch(/^\s*import\s+(?!type\s)/m);
  });
});
