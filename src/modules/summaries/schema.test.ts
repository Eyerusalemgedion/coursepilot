import { describe, expect, it } from "vitest";
import { summarySource } from "./schema";

const base = { type: "NOTE", title: "T", description: null, textStatus: null, extractedText: null, isImage: false };
const long = "word ".repeat(60);

describe("what can be summarized", () => {
  it("a note with enough text", () => {
    expect(summarySource({ ...base, description: long })).toMatchObject({ ok: true, kind: "note", partial: false });
    expect(summarySource({ ...base, description: "short" })).toEqual({ ok: false, why: "too-short" });
    expect(summarySource({ ...base, description: "  " })).toEqual({ ok: false, why: "empty" });
  });

  it("a file whose text was read, marked partial when it was cut at 20,000 characters", () => {
    const file = { ...base, type: "FILE", textStatus: "READ" };
    expect(summarySource({ ...file, extractedText: long })).toMatchObject({ ok: true, kind: "file", partial: false });
    expect(summarySource({ ...file, extractedText: "x".repeat(20_000) })).toMatchObject({ ok: true, partial: true });
  });

  it("never links, videos or books: CoursePilot doesn't fetch pages", () => {
    for (const type of ["LINK", "YOUTUBE", "BOOK", "COURSE", "OTHER"]) {
      expect(summarySource({ ...base, type, description: long })).toEqual({ ok: false, why: "not-readable-type" });
    }
  });

  it("says why a file can't be summarized", () => {
    const file = { ...base, type: "FILE" };
    expect(summarySource({ ...file, textStatus: "NOT_READ", isImage: true })).toEqual({ ok: false, why: "image" });
    expect(summarySource({ ...file, textStatus: "NO_TEXT" })).toEqual({ ok: false, why: "scan" });
    expect(summarySource({ ...file, textStatus: "READING" })).toEqual({ ok: false, why: "reading" });
    expect(summarySource({ ...file, textStatus: "FAILED" })).toEqual({ ok: false, why: "read-failed" });
  });
});
