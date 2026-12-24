import { feedbackAccess } from "@ayasofyazilim-clomerce/ui/lib/feedback-access";
import {
  feedbackListHref,
  feedbackListQuery,
  isFeedbackId,
} from "@ayasofyazilim-clomerce/ui/lib/feedback-list-query";

const BASE = { canList: true, canOpen: true };
const sender = feedbackAccess({ ...BASE, canSeeOwn: true });
const admin = feedbackAccess({ ...BASE, canSeeOrganisation: true });
const host = feedbackAccess({ ...BASE, canSeeAll: true });
const hostSender = feedbackAccess({
  ...BASE,
  canSeeAll: true,
  canSend: true,
  canSeeOwn: true,
});

const ME = "3A259B66-7ED3-F7FA-5B4B-97BDB31760C5";
const OTHER = "11111111-2222-3333-4444-555555555555";
const ORGANISATION = "AAAAAAAA-BBBB-CCCC-DDDD-EEEEEEEEEEEE";

type Params = Parameters<typeof feedbackListQuery>[0]["params"];
const read = (params: Params, access = admin, userId: string | null = ME) =>
  feedbackListQuery({ params, access, userId });

describe("feedbackListQuery: the view", () => {
  it("opens on the user's default view", () => {
    expect(read({}, sender).view).toBe("mine");
    expect(read({}, admin).view).toBe("organisation");
    expect(read({}, host).view).toBe("all");
    expect(read({}, hostSender).view).toBe("all");
  });

  it("takes the view from the address when the user has it, and falls back when not", () => {
    expect(read({ view: "shared" }, sender).view).toBe("shared");
    expect(read({ view: "mine" }, hostSender).view).toBe("mine");
    expect(read({ view: "organisation" }, sender).view).toBe("mine");
    expect(read({ view: "nonsense" }, admin).view).toBe("organisation");
    expect(read({ view: "mine" }, host).view).toBe("all");
  });

  it("has no view for a user without a list", () => {
    expect(read({}, feedbackAccess({})).view).toBeNull();
  });
});

describe("feedbackListQuery: Mine", () => {
  it.each([
    ["a sender", sender],
    ["an admin", admin],
    ["someone who sees everything", hostSender],
  ])("filters to the own id in lower case for %s", (_, access) => {
    const { query, senderFilter } = read({ view: "mine" }, access);
    expect(query.filterCreatorUserId).toBe(ME.toLowerCase());
    expect(query.visibility).toBeUndefined();
    expect(senderFilter).toBeNull();
  });

  it("ignores a sender in the address, so it only ever shows the own items", () => {
    for (const access of [admin, hostSender]) {
      const { query, senderFilter } = read(
        { view: "mine", filterCreatorUserId: OTHER },
        access
      );
      expect(query.filterCreatorUserId).toBe(ME.toLowerCase());
      expect(senderFilter).toBeNull();
    }
  });

  it("shows nothing rather than everything when the user has no id", () => {
    for (const access of [sender, hostSender]) {
      expect(
        read({ view: "mine" }, access, null).query.filterCreatorUserId
      ).toBe("00000000-0000-0000-0000-000000000000");
    }
  });
});

describe("feedbackListQuery: Shared and the organisation", () => {
  it("narrows Shared to the public items, whatever the address says", () => {
    const { query } = read({ view: "shared", visibility: "Private" }, sender);
    expect(query.visibility).toBe("Public");
    expect(query.filterCreatorUserId).toBeUndefined();
  });

  it("puts a chosen sender in the query and hands it back", () => {
    const { query, senderFilter } = read({
      filterCreatorUserId: ORGANISATION,
    });
    expect(query.filterCreatorUserId).toBe(ORGANISATION.toLowerCase());
    expect(senderFilter).toBe(ORGANISATION.toLowerCase());
  });

  it("drops a sender that is not an id", () => {
    const { query, senderFilter } = read({
      filterCreatorUserId: "not-an-id; drop table",
    });
    expect(query.filterCreatorUserId).toBeUndefined();
    expect(senderFilter).toBeNull();
  });
});

describe("feedbackListQuery: the filters", () => {
  it("keeps a known status and visibility, and drops an unknown one", () => {
    expect(
      read({ status: "UnderReview", visibility: "Private" }).query
    ).toMatchObject({ status: "UnderReview", visibility: "Private" });
    const { query } = read({ status: "Open", visibility: "Everyone" });
    expect(query.status).toBeUndefined();
    expect(query.visibility).toBeUndefined();
  });

  it("trims a module and cuts it at the service's limit", () => {
    expect(read({ module: " safety " }).query.module).toBe("safety");
    expect(read({ module: "z".repeat(500) }).query.module).toHaveLength(128);
    expect(read({ module: "  " }).query.module).toBeUndefined();
  });

  it("takes an organisation only for a user who sees them all, and only as an id", () => {
    const params = { filterTenantId: ORGANISATION };
    expect(read(params, host).query.filterTenantId).toBe(
      ORGANISATION.toLowerCase()
    );
    expect(read(params, admin).query.filterTenantId).toBeUndefined();
    expect(
      read({ filterTenantId: "x" }, host).query.filterTenantId
    ).toBeUndefined();
  });

  it("takes the first value when the address repeats a key", () => {
    expect(read({ status: ["Done", "New"] }).query.status).toBe("Done");
  });
});

describe("feedbackListQuery: paging", () => {
  it("starts at page one with ten rows", () => {
    expect(read({}).query).toEqual({ skipCount: 0, maxResultCount: 10 });
  });

  it("keeps the page size between 1 and 100", () => {
    expect(read({ maxResultCount: "1000" }).query.maxResultCount).toBe(100);
    expect(read({ maxResultCount: "0" }).query.maxResultCount).toBe(1);
    expect(read({ maxResultCount: "50" }).query.maxResultCount).toBe(50);
  });

  it("falls back on a value that is not a whole number", () => {
    expect(
      read({ skipCount: "-5", maxResultCount: "ten" }).query
    ).toMatchObject({ skipCount: 0, maxResultCount: 10 });
    expect(read({ skipCount: "20" }).query.skipCount).toBe(20);
    expect(read({ skipCount: "9".repeat(20) }).query.skipCount).toBe(0);
  });
});

describe("feedbackListHref", () => {
  it("builds the address of a view with the kept filters", () => {
    expect(feedbackListHref({ basePath: "/en/feedback" })).toBe("/en/feedback");
    expect(feedbackListHref({ basePath: "/tr/ideas", view: "shared" })).toBe(
      "/tr/ideas?view=shared"
    );
    expect(
      feedbackListHref({
        basePath: "/en/feedback",
        view: "organisation",
        keep: { status: "New", module: undefined, filterCreatorUserId: OTHER },
      })
    ).toBe(
      `/en/feedback?view=organisation&status=New&filterCreatorUserId=${OTHER}`
    );
  });
});

describe("isFeedbackId", () => {
  it("takes a GUID in either case and nothing else", () => {
    const id = "abcdef00-0000-4000-8000-000000000001";
    expect(isFeedbackId(id)).toBe(true);
    expect(isFeedbackId(id.toUpperCase())).toBe(true);
    for (const value of ["", id.slice(0, -1), `../${id}`, `${id}\n`]) {
      expect(isFeedbackId(value)).toBe(false);
    }
  });
});
