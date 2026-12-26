import type { ChangeListDay } from "@ayasofyazilim-clomerce/ui/custom/change-list";

/**
 * Lists that use none of the optional per-entry fields (`badge`, `actions`, `earlierText`). The markup these render is
 * pinned in `change-list-baseline.json`, captured from the component as it was before those fields existed, so a change
 * to the component can show that such an entry still renders as it did.
 */
export const BASELINE_LISTS: Record<string, ChangeListDay[]> = {
  fieldsAndDetail: [
    {
      id: "2026-12-16",
      heading: "16 Dec 2026",
      dateTime: "2026-12-16",
      entries: [
        {
          id: "e3",
          who: "sam",
          action: "changed 2 fields",
          time: "14:12",
          dateTime: "2026-12-16T14:12:00Z",
          tone: "primary",
          fields: [
            { label: "Status", from: "Draft", to: "Approved" },
            { label: "Reviewer note", from: null, to: "Checked twice\nlooks fine" },
          ],
        },
        {
          id: "e2",
          who: "sam",
          action: "added a file",
          time: "09:31",
          tone: "success",
          detail: "plan.pdf · Scan · PDF · 1.2 MB",
        },
      ],
    },
  ],
  summaryAndFold: [
    {
      id: "2026-11-14",
      heading: "14 Nov 2026",
      dateTime: "2026-11-14",
      entries: [
        {
          id: "e1",
          who: "System",
          action: "created the record",
          time: "10:57",
          summary: "with 2 fields filled",
          firstValues: [
            { label: "Title", value: "Quarterly plan" },
            { label: "Owner", value: null },
          ],
        },
        {
          id: "e0",
          who: "System",
          action: "created another record",
          time: "10:58",
          firstValues: [{ label: "Title", value: "Annual plan" }],
        },
      ],
    },
  ],
  bareEntries: [
    {
      id: "d",
      heading: "A day without a machine-readable date",
      entries: [
        { id: "a", who: "sam", action: "opened the record", time: "08:00" },
        { id: "b", who: "System", action: "closed the record", time: "17:45", summary: "after 9 hours" },
      ],
    },
  ],
};
