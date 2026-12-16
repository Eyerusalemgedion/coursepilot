import { describe, expect, it } from "vitest";
import { applyCitations, AskSchema, historyText, NOT_FOUND_ANSWER, recordHref, splitCitations, type IssuedRef } from "./schema";

const issued = new Map<string, IssuedRef>([
  ["J1", { type: "entry", id: "e1", title: "Recursion practice" }],
  ["L1", { type: "resource", id: "r1", title: "Base cases" }],
  ["T1", { type: "topic", id: "t1", title: "Recursion" }],
]);

describe("applyCitations", () => {
  it("numbers refs in order of first use and keeps repeats on the same number", () => {
    const r = applyCitations("A [L1]. B [J1, L1]. C [J1].", issued);
    expect(r.status).toBe("ANSWERED");
    expect(r.content).toBe("A [1]. B [2][1]. C [2].");
    expect(r.citations.map((c) => [c.n, c.id])).toEqual([[1, "r1"], [2, "e1"]]);
  });

  it("removes refs the tools never returned, and tidies the space they leave", () => {
    expect(applyCitations("A [J1] and B [J9].", issued).content).toBe("A [1] and B.");
    expect(applyCitations("Only [L4; T7] here.", issued)).toEqual({ content: NOT_FOUND_ANSWER, citations: [], status: "NOT_FOUND" });
  });

  it("an answer with no citation at all is not shown", () => {
    expect(applyCitations("Photosynthesis makes sugar.", issued).status).toBe("NOT_FOUND");
    expect(applyCitations("", issued).content).toBe(NOT_FOUND_ANSWER);
  });

  it("ignores database IDs or other bracketed text", () => {
    expect(applyCitations("See [cm123abc] and [1] and [J1].", issued).content).toBe("See [cm123abc] and [1] and [1].");
  });

  it("works around Ethiopic punctuation", () => {
    expect(applyCitations("ተደጋጋሚ ተግባር [J1] [L9]።", issued).content).toBe("ተደጋጋሚ ተግባር [1]።");
  });
});

describe("helpers", () => {
  it("links each record type to its page", () => {
    expect([recordHref({ type: "entry", id: "a" }), recordHref({ type: "resource", id: "b" }), recordHref({ type: "topic", id: "c" })]).toEqual([
      "/journal/a",
      "/library/b",
      "/journal/topics/c",
    ]);
  });
  it("splits an answer into text and markers, and drops markers for history", () => {
    expect(splitCitations("A [1]. B [2]")).toEqual([{ text: "A " }, { n: 1 }, { text: ". B " }, { n: 2 }]);
    expect(historyText("A [1]. B [2]")).toBe("A. B");
  });
  it("validates a question", () => {
    expect(AskSchema.safeParse({ question: "  ", conversationId: "" }).success).toBe(false);
    expect(AskSchema.safeParse({ question: "x".repeat(1001), conversationId: "" }).success).toBe(false);
    expect(AskSchema.parse({ question: " Hi ", conversationId: "" })).toEqual({ question: "Hi", conversationId: null });
    expect(AskSchema.safeParse({ question: "Hi", conversationId: "../x" }).success).toBe(false);
  });
});
