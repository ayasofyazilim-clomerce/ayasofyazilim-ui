/**
 * @jest-environment node
 * @jest-environment-options {"customExportConditions": ["react-server", "node"]}
 */
import * as React from "react";
import { FormReadyComponent } from "../custom/form-ready";
import { NotFoundComponent } from "../custom/not-found-component";

// A server component runs with React's "react-server" build, which has no
// client hooks (useState, useEffect, useRef, useContext …), so calling one
// throws. This file resolves React with that condition and calls each
// component as a plain function, as a server render does: a hook added to
// either module fails here.
//
// next/link is a client module: in a server render it is a client reference
// and its code never runs there. Jest has no bundler to make that swap, so it
// is stubbed here (lucide-react is stubbed for every file in jest.setup.ts).
jest.mock("next/link", () => ({
  __esModule: true,
  default: function Link() {
    return null;
  },
}));

describe("components a server component can render", () => {
  it("run here with the React build that has no client hooks", () => {
    expect(React.useState).toBeUndefined();
    expect(React.useEffect).toBeUndefined();
    expect(React.useRef).toBeUndefined();
    expect(React.useContext).toBeUndefined();
  });

  it("NotFoundComponent calls no client hook", () => {
    const cases = [
      {},
      {
        labels: { title: "Missing", description: "Gone", goHome: "Home" },
        homeHref: "/en",
        icon: <svg />,
        className: "border",
      },
      { showHomeButton: false },
    ];
    for (const props of cases) {
      expect(React.isValidElement(NotFoundComponent(props))).toBe(true);
    }
  });

  it("FormReadyComponent calls no client hook, covered or not", () => {
    const content = {
      icon: <svg />,
      title: "There are no categories yet",
      message: "Create a category first.",
      action: <a href="/categories/new">New category</a>,
    };
    const cases = [
      { active: true, content },
      { active: true, content, variant: "compact" as const },
      { active: false, content },
      { active: true, content: null },
    ];
    for (const props of cases) {
      expect(
        React.isValidElement(
          FormReadyComponent({ ...props, children: <form /> })
        )
      ).toBe(true);
    }
  });
});
