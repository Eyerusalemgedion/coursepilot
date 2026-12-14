import { describe, expect, it } from "vitest";
import { batchMessage, ProposalSchema, riskOf } from "./schema";

describe("riskOf", () => {
  it("only link additions are low risk", () => {
    expect(riskOf("LINK_RESOURCE_TOPIC")).toBe("LOW");
    expect(riskOf("LINK_ACTIVITY_TOPIC")).toBe("LOW");
    for (const kind of ["CREATE_TOPIC", "ADD_TASK", "ADD_ASSIGNMENT", "ADD_EXAM", "DELETE_RESOURCE", ""]) expect(riskOf(kind)).toBe("NORMAL");
  });
});

describe("ProposalSchema", () => {
  it("fills defaults and trims", () => {
    expect(ProposalSchema.parse({ kind: "CREATE_TOPIC", payload: { scope: { kind: "space", id: "abc" }, name: "  Heaps " } })).toEqual({
      kind: "CREATE_TOPIC",
      payload: { scope: { kind: "space", id: "abc" }, name: "Heaps", parentId: null, reason: "", quote: null },
    });
  });
  it("refuses empty or overlong names and odd IDs", () => {
    expect(ProposalSchema.safeParse({ kind: "CREATE_TOPIC", payload: { scope: { kind: "space", id: "abc" }, name: " " } }).success).toBe(false);
    expect(ProposalSchema.safeParse({ kind: "CREATE_TOPIC", payload: { scope: { kind: "space", id: "abc" }, name: "x".repeat(121) } }).success).toBe(false);
    expect(ProposalSchema.safeParse({ kind: "LINK_ACTIVITY_TOPIC", payload: { activityId: "../x", topicId: "t" } }).success).toBe(false);
  });
});

describe("batchMessage", () => {
  it("writes the result from the counts in the address", () => {
    expect(batchMessage({ dismissed: "1" })).toBe("Dismissed 1 suggestion.");
    expect(batchMessage({ dismissed: "3" })).toBe("Dismissed 3 suggestions.");
    expect(batchMessage({ accepted: "2", failed: "1", review: "2" })).toBe(
      "Accepted 2 suggestions. 1 couldn't be done (see below). 2 from the Inbox need their date and time checked, so they're still waiting.",
    );
    expect(batchMessage({ accepted: "<script>" })).toBeNull();
    expect(batchMessage({})).toBeNull();
  });
});
