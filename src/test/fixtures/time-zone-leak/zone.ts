/**
 * The zone this process runs in: its name and its offsets in winter and
 * summer. Self-contained, so a test can also run its source in a fresh process.
 */
export function zone(): string {
  return [
    Intl.DateTimeFormat().resolvedOptions().timeZone,
    new Date(2025, 0, 15).getTimezoneOffset(),
    new Date(2025, 6, 15).getTimezoneOffset(),
  ].join(" ");
}
