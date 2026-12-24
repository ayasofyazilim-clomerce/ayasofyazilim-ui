/**
 * @jest-environment node
 * @jest-environment-options {"customExportConditions": ["react-server", "node"]}
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import * as React from "react";
import * as ts from "typescript";
import { FeedbackSenderChip } from "@ayasofyazilim-clomerce/ui/custom/feedback-sender-chip";
import {
  feedbackAccess,
  feedbackItemActions,
} from "@ayasofyazilim-clomerce/ui/lib/feedback-access";
import {
  buildFeedbackThread,
  feedbackStatusLook,
  readFeedbackNotes,
} from "@ayasofyazilim-clomerce/ui/lib/feedback-item";
import { DEFAULT_FEEDBACK_LIST_LABELS } from "@ayasofyazilim-clomerce/ui/lib/feedback-labels";
import {
  feedbackListHref,
  feedbackListQuery,
} from "@ayasofyazilim-clomerce/ui/lib/feedback-list-query";

// A client module in a server render (see react-server-components.test.tsx).
jest.mock("next/link", () => ({
  __esModule: true,
  default: function Link() {
    return null;
  },
}));

const SRC = join(__dirname, "..");
const PACKAGE = "@ayasofyazilim-clomerce/ui/";

/** The module and everything of ours it loads at run time, as paths under src. */
function loadedModules(entry: string, seen = new Set<string>()): Set<string> {
  const file = [".ts", ".tsx"]
    .map((extension) => join(SRC, entry + extension))
    .find(existsSync);
  if (!file) throw new Error(`No module ${entry}`);
  const path = relative(SRC, file).split(sep).join("/");
  if (seen.has(path)) return seen;
  seen.add(path);
  // Compiled, so that the imports of types are gone.
  const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
    fileName: file,
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  });
  for (const { fileName } of ts.preProcessFile(outputText).importedFiles) {
    if (fileName.startsWith(".")) {
      loadedModules(relative(SRC, join(dirname(file), fileName)), seen);
    }
    if (fileName.startsWith(PACKAGE)) {
      loadedModules(fileName.slice(PACKAGE.length), seen);
    }
  }
  return seen;
}

describe("the feedback rules on the server", () => {
  it("run without a DOM and without React's client hooks", () => {
    expect(typeof window).toBe("undefined");
    expect(React.useState).toBeUndefined();

    const can = { canSeeOwn: true, canList: true };
    const { view, query } = feedbackListQuery({
      params: { status: "New" },
      access: feedbackAccess(can),
      userId: null,
    });
    expect(view).toBe("mine");
    expect(query.status).toBe("New");
    expect(feedbackListHref({ basePath: "/feedback" })).toBe("/feedback");
    expect(feedbackItemActions(can, true).isAuthor).toBe(true);
    expect(feedbackStatusLook("New").badge).toBe("info");
    expect(DEFAULT_FEEDBACK_LIST_LABELS.you).toBe("You");

    const text =
      'Hi\n\nNotes (1) · Orders · /orders · 1440x900\n1. "Late" [element 1,1 9x9] — cell "x"';
    expect(readFeedbackNotes(text)?.before).toBe("Hi");
    const { message } = buildFeedbackThread({
      item: { text },
      currentUserRef: null,
      formatTime: String,
    });
    expect(message.who).toBe("Unknown user");
  });

  it("FeedbackSenderChip calls no client hook", () => {
    expect(
      React.isValidElement(
        FeedbackSenderChip({
          text: "Sent by Sam",
          clearLabel: "Show every sender",
          clearHref: "/feedback",
        })
      )
    ).toBe(true);
  });

  it("follows the run-time imports and leaves out the types", () => {
    expect([...loadedModules("lib/feedback-list-query")]).toEqual([
      "lib/feedback-list-query.ts",
      "lib/feedback-access.ts",
    ]);
    expect([...loadedModules("lib/feedback-item")]).toEqual([
      "lib/feedback-item.ts",
      "lib/feedback-access.ts",
      "lib/feedback-labels.ts",
      "lib/feedback-labels.internal.ts",
      "lib/fill-template.ts",
      "lib/page-notes-text.ts",
    ]);
  });

  it.each([
    "lib/feedback-access",
    "lib/feedback-list-query",
    "lib/feedback-labels",
    "lib/feedback-item",
    "custom/feedback-sender-chip",
  ])("%s loads no client module", (entry) => {
    for (const path of loadedModules(entry)) {
      const source = readFileSync(join(SRC, path), "utf8");
      expect(`${path}: ${/^\s*["']use client["']/m.test(source)}`).toBe(
        `${path}: false`
      );
    }
  });
});
