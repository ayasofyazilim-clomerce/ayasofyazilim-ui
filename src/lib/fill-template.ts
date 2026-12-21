/** Replaces `{0}`, `{1}` … in a text with the values given. A `{n}` with no value is left as it is. */
export function fillTemplate(
  template: string,
  ...values: (string | number)[]
): string {
  // A function replacer, so a `$` in a value is not special.
  return template.replace(/\{(\d+)\}/g, (match, index) =>
    Number(index) < values.length ? String(values[Number(index)]) : match
  );
}
