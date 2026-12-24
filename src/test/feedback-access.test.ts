import {
  canOpenFeedbackItem,
  feedbackAccess,
  feedbackItemActions,
  feedbackScope,
  feedbackUserRef,
  isFeedbackAuthor,
  isFeedbackAvailable,
  type FeedbackCapabilities,
} from "@ayasofyazilim-clomerce/ui/lib/feedback-access";

const without = (
  can: FeedbackCapabilities,
  ...names: (keyof FeedbackCapabilities)[]
): FeedbackCapabilities => ({
  ...can,
  ...Object.fromEntries(names.map((name) => [name, false])),
});

/** A plain user, who sends feedback and reads their own. */
const SENDER: FeedbackCapabilities = {
  canSeeOwn: true,
  canList: true,
  canOpen: true,
  canSend: true,
  canReplyOwn: true,
  canViewImages: true,
  canDownloadFiles: true,
  canReadFiles: true,
};
/** Handles the feedback of their organisation. */
const ADMIN: FeedbackCapabilities = {
  ...SENDER,
  canSeeOrganisation: true,
  canReply: true,
  canSetStatus: true,
  canSetIssueLink: true,
  canDelete: true,
  canDeleteImages: true,
  canDeleteFiles: true,
};
/** Handles the feedback of every organisation and sends none. */
const HOST: FeedbackCapabilities = {
  canSeeAll: true,
  canList: true,
  canOpen: true,
  canReply: true,
  canSetStatus: true,
  canSetIssueLink: true,
  canDelete: true,
  canDeleteImages: true,
  canDownloadFiles: true,
  canReadFiles: true,
  canDeleteFiles: true,
};

describe("feedbackScope", () => {
  it("is the widest scope the user has", () => {
    expect(feedbackScope(SENDER)).toBe("own");
    expect(feedbackScope(ADMIN)).toBe("organisation");
    expect(feedbackScope(HOST)).toBe("all");
    expect(feedbackScope({ ...ADMIN, canSeeAll: true })).toBe("all");
  });

  it("is null when the user may see nothing, whatever else they may do", () => {
    expect(feedbackScope({})).toBeNull();
    expect(feedbackScope({ canList: true, canSend: true })).toBeNull();
  });
});

describe("feedbackAccess", () => {
  it("gives a plain sender Mine and Shared, opening on Mine", () => {
    expect(feedbackAccess(SENDER)).toEqual({
      scope: "own",
      canManage: false,
      canList: true,
      views: ["mine", "shared"],
      defaultView: "mine",
      canFilterByOrganisation: false,
      canOpenItem: true,
    });
  });

  it("gives an organisation's admin Mine and the organisation, opening on the organisation", () => {
    expect(feedbackAccess(ADMIN)).toEqual({
      scope: "organisation",
      canManage: true,
      canList: true,
      views: ["mine", "organisation"],
      defaultView: "organisation",
      canFilterByOrganisation: false,
      canOpenItem: true,
    });
  });

  it("gives someone who sees everything All only, with the Organisation filter", () => {
    expect(feedbackAccess(HOST)).toEqual({
      scope: "all",
      canManage: true,
      canList: true,
      views: ["all"],
      defaultView: "all",
      canFilterByOrganisation: true,
      canOpenItem: true,
    });
  });

  describe("for someone who sees everything and sends feedback too", () => {
    const HOST_SENDER = { ...HOST, canSend: true, canSeeOwn: true };

    it("puts Mine next to All, and still opens on All", () => {
      expect(feedbackAccess(HOST_SENDER)).toMatchObject({
        scope: "all",
        views: ["mine", "all"],
        defaultView: "all",
        canManage: true,
        canFilterByOrganisation: true,
      });
    });

    it.each(["canSend", "canSeeOwn"] as const)(
      "gives no Mine without %s",
      (name) => {
        expect(feedbackAccess(without(HOST_SENDER, name))).toMatchObject({
          views: ["all"],
          defaultView: "all",
        });
      }
    );

    it("gives no Mine without a list", () => {
      expect(feedbackAccess(without(HOST_SENDER, "canList"))).toMatchObject({
        views: [],
        defaultView: null,
      });
    });
  });

  it("gives no list without canList, even with a scope", () => {
    expect(feedbackAccess(without(ADMIN, "canList"))).toEqual({
      scope: "organisation",
      canManage: true,
      canList: false,
      views: [],
      defaultView: null,
      canFilterByOrganisation: false,
      canOpenItem: false,
    });
  });

  it("gives no list without a scope", () => {
    expect(feedbackAccess({ canList: true }).canList).toBe(false);
    expect(feedbackAccess({}).canList).toBe(false);
  });

  it("does not open an item without canOpen", () => {
    expect(feedbackAccess(without(SENDER, "canOpen"))).toMatchObject({
      canList: true,
      canOpenItem: false,
    });
  });
});

describe("feedbackItemActions", () => {
  it("lets a plain sender reply on their own item and read its files, and nothing else", () => {
    expect(feedbackItemActions(SENDER, true)).toEqual({
      setStatus: false,
      reply: true,
      setIssueLink: false,
      deleteItem: false,
      deleteImage: false,
      viewImages: true,
      downloadFile: true,
      readFile: true,
      deleteFile: false,
      isAuthor: true,
    });
  });

  it("needs the scope too: a reply, a status and a link at the own scope are not offered", () => {
    expect(
      feedbackItemActions(
        { ...SENDER, canReply: true, canSetStatus: true, canSetIssueLink: true },
        false
      )
    ).toMatchObject({ reply: false, setStatus: false, setIssueLink: false });
  });

  it("lets an admin handle an item they did not send", () => {
    expect(feedbackItemActions(ADMIN, false)).toEqual({
      setStatus: true,
      reply: true,
      setIssueLink: true,
      deleteItem: true,
      deleteImage: true,
      viewImages: true,
      downloadFile: true,
      readFile: true,
      deleteFile: true,
      isAuthor: false,
    });
  });

  it("lets someone who sees everything handle any item", () => {
    expect(feedbackItemActions(HOST, false)).toMatchObject({
      setStatus: true,
      reply: true,
      setIssueLink: true,
      deleteItem: true,
    });
  });

  it("lets a sender who may delete remove their own item, but not another's", () => {
    const can = {
      ...SENDER,
      canDelete: true,
      canDeleteImages: true,
      canDeleteFiles: true,
    };
    expect(feedbackItemActions(can, true)).toMatchObject({
      deleteItem: true,
      deleteImage: true,
      deleteFile: true,
    });
    expect(feedbackItemActions(can, false)).toMatchObject({
      deleteItem: false,
      deleteImage: false,
      deleteFile: false,
    });
  });

  it.each([
    ["canSetStatus", "setStatus"],
    ["canSetIssueLink", "setIssueLink"],
    ["canReply", "reply"],
    ["canDelete", "deleteItem"],
    ["canDeleteImages", "deleteImage"],
    ["canViewImages", "viewImages"],
    ["canDownloadFiles", "downloadFile"],
    ["canReadFiles", "readFile"],
    ["canDeleteFiles", "deleteFile"],
  ] as const)("takes away one action without %s", (name, action) => {
    expect(feedbackItemActions(without(ADMIN, name), false)).toEqual({
      ...feedbackItemActions(ADMIN, false),
      [action]: false,
    });
  });

  it("works a reply out from canReply with the scope, or from canReplyOwn on an own item", () => {
    const reply = (can: FeedbackCapabilities, isAuthor: boolean) =>
      feedbackItemActions(can, isAuthor).reply;
    expect(reply(SENDER, true)).toBe(true);
    expect(reply(SENDER, false)).toBe(false);

    const replyAtOwnScope = {
      ...without(SENDER, "canReplyOwn"),
      canReply: true,
    };
    expect(reply(replyAtOwnScope, true)).toBe(false);
    expect(reply(replyAtOwnScope, false)).toBe(false);

    const onlyOwn = without(ADMIN, "canReply");
    expect(reply(onlyOwn, true)).toBe(true);
    expect(reply(onlyOwn, false)).toBe(false);

    const onlyManaged = without(ADMIN, "canReplyOwn");
    expect(reply(onlyManaged, true)).toBe(true);
    expect(reply(onlyManaged, false)).toBe(true);

    expect(reply(without(ADMIN, "canReply", "canReplyOwn"), true)).toBe(false);

    const hostSender = { ...without(HOST, "canReply"), canReplyOwn: true };
    expect(reply(hostSender, true)).toBe(true);
    expect(reply(hostSender, false)).toBe(false);
  });
});

describe("isFeedbackAuthor", () => {
  const me = "3A259B66-7ED3-F7FA-5B4B-97BDB31760C5";

  it("compares the two ids in lower case", () => {
    expect(isFeedbackAuthor(me, me.toLowerCase())).toBe(true);
    expect(isFeedbackAuthor(me, "11111111-2222-3333-4444-555555555555")).toBe(
      false
    );
  });

  it("is false without an id on either side", () => {
    expect(isFeedbackAuthor(null, me)).toBe(false);
    expect(isFeedbackAuthor(me, null)).toBe(false);
    expect(isFeedbackAuthor(undefined, undefined)).toBe(false);
    expect(isFeedbackAuthor("", "")).toBe(false);
  });
});

describe("feedbackUserRef", () => {
  it("writes an id in lower case, and nothing for no id", () => {
    expect(feedbackUserRef("ABC-DEF")).toBe("abc-def");
    expect(feedbackUserRef(null)).toBeNull();
    expect(feedbackUserRef(undefined)).toBeNull();
    expect(feedbackUserRef("")).toBeNull();
  });
});

describe("canOpenFeedbackItem", () => {
  it("needs canOpen and a scope, not the list", () => {
    expect(canOpenFeedbackItem(SENDER)).toBe(true);
    expect(canOpenFeedbackItem(without(SENDER, "canList"))).toBe(true);
    expect(canOpenFeedbackItem(without(SENDER, "canOpen"))).toBe(false);
    expect(canOpenFeedbackItem(without(SENDER, "canSeeOwn"))).toBe(false);
    expect(canOpenFeedbackItem({})).toBe(false);
  });
});

describe("isFeedbackAvailable", () => {
  function gate({
    enabled = true,
    canSend = true,
    answer = async () => true,
  }: {
    enabled?: boolean;
    canSend?: boolean;
    answer?: () => Promise<boolean>;
  } = {}) {
    const getAvailability = jest.fn(answer);
    return {
      result: isFeedbackAvailable({ enabled, canSend, getAvailability }),
      getAvailability,
    };
  }

  it("is on when it is enabled, the user may send and the service says so", async () => {
    const { result, getAvailability } = gate();
    await expect(result).resolves.toBe(true);
    expect(getAvailability).toHaveBeenCalledTimes(1);
  });

  it.each([{ enabled: false }, { canSend: false }])(
    "is off, and asks nothing, with %j",
    async (options) => {
      const { result, getAvailability } = gate(options);
      await expect(result).resolves.toBe(false);
      expect(getAvailability).not.toHaveBeenCalled();
    }
  );

  it("is off when the service says no, or something else than a boolean", async () => {
    await expect(gate({ answer: async () => false }).result).resolves.toBe(
      false
    );
    await expect(
      gate({ answer: async () => undefined as unknown as boolean }).result
    ).resolves.toBe(false);
  });

  it("is off when the call fails", async () => {
    await expect(
      gate({ answer: () => Promise.reject(new Error("network down")) }).result
    ).resolves.toBe(false);
  });

  it("is off when the service gives no answer in time", async () => {
    jest.useFakeTimers();
    try {
      const { result } = gate({ answer: () => new Promise(() => {}) });
      await jest.advanceTimersByTimeAsync(3000);
      await expect(result).resolves.toBe(false);
      expect(jest.getTimerCount()).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });

  it("leaves no timer behind after an answer", async () => {
    jest.useFakeTimers();
    try {
      await expect(gate().result).resolves.toBe(true);
      expect(jest.getTimerCount()).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });
});
