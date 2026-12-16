import { describe, expect, it } from "vitest";
import { defaultScriptedText } from "@/server/ai/scripted";
import { buildMatchRequest, buildTopicsRequest } from "./service";
import { cleanReason, cleanTopicName, MatchesReplySchema, topicSuggestFailureMessage, topicSuggestSuccessMessage, TopicsReplySchema } from "./schema";

describe("cleaning", () => {
  it("names are single-spaced and 1–120 characters", () => {
    expect(cleanTopicName("  Merge   sort ")).toBe("Merge sort");
    expect(cleanTopicName("   ")).toBeNull();
    expect(cleanTopicName("x".repeat(121))).toBeNull();
    expect(cleanTopicName("የኮምፒውተር ሳይንስ")).toBe("የኮምፒውተር ሳይንስ");
  });
  it("reasons are cut to one line", () => {
    expect(cleanReason("a\n b")).toBe("a b");
    expect(cleanReason("x".repeat(400))).toHaveLength(298);
  });
});

describe("messages", () => {
  it("says what happened, in words", () => {
    expect(topicSuggestSuccessMessage({ proposed: 0, autoRun: 0, dropped: 0 }, "topics")).toMatch(/^No new topics/);
    expect(topicSuggestSuccessMessage({ proposed: 2, autoRun: 1, dropped: 1 }, "matches")).toBe(
      "1 suggestion is waiting for you below. 1 link was added for you (Auto for low-risk); you can undo it below. 1 was left out because its quote wasn't found in your text.",
    );
    expect(topicSuggestFailureMessage("no-text", "course")).toContain("this course's Library entries");
    expect(topicSuggestFailureMessage("off", "space")).toContain("AI");
  });
});

describe("the scripted provider (development and e2e)", () => {
  it("answers a topics request with real quotes from each material", () => {
    const req = buildTopicsRequest([], [{ key: "m1", title: "Sorting", text: "Merge sort splits a list in half and merges the halves." }]);
    const reply = TopicsReplySchema.parse(JSON.parse(defaultScriptedText(req)));
    expect(reply.topics).toEqual([expect.objectContaining({ name: "Scripted: Merge sort splits a", source: "m1", quote: "Merge sort splits a list in half and merges the halves." })]);
  });
  it("answers a match request with the first topic", () => {
    const req = buildMatchRequest([{ key: "t1", label: "Sorting (Algorithms)" }], "Sorting", "Merge sort splits a list in half and merges the halves.");
    expect(MatchesReplySchema.parse(JSON.parse(defaultScriptedText(req))).matches).toEqual([expect.objectContaining({ topic: "t1" })]);
  });
});
