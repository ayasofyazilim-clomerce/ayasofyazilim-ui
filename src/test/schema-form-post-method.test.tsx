import { renderToString } from "react-dom/server";
import type { RJSFSchema } from "@rjsf/utils";
import { SchemaForm } from "../custom/schema-form";

/**
 * A form sent before the page's JavaScript runs is sent by the browser. With
 * its default, GET, every field, passwords too, lands in the address, the
 * history and the server's log.
 */
const schema: RJSFSchema = {
  type: "object",
  properties: { newPassword: { type: "string", title: "New password" } },
};
const uiSchema = { newPassword: { "ui:widget": "password" } };

const serverForm = (props?: { method?: string }) => {
  const page = document.createElement("div");
  page.innerHTML = renderToString(
    <SchemaForm schema={schema} uiSchema={uiSchema} {...props} />
  );
  return page.querySelector("form")!;
};

describe("SchemaForm before the page's JavaScript runs", () => {
  it("would send its fields with POST, so not in the address", () => {
    const form = serverForm();
    expect(form.querySelector("input[name]")).not.toBeNull();
    expect(form.method).toBe("post");
  });

  it("stays POST when the caller passes undefined", () => {
    expect(serverForm({ method: undefined }).method).toBe("post");
  });

  it("uses the caller's method", () => {
    expect(serverForm({ method: "get" }).method).toBe("get");
  });
});
