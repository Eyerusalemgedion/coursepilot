import { describe, expect, it } from "vitest";
import { QuickCaptureSchema } from "./schema";

const capture = (text: string) => QuickCaptureSchema.safeParse(text);

describe("Quick Capture (L6)", () => {
  it("saves web addresses as links, and YouTube links as videos", () => {
    expect(capture("https://developer.mozilla.org/en-US/docs/Web/CSS/grid")).toMatchObject({ success: true, data: { type: "LINK", domain: "developer.mozilla.org", title: "developer.mozilla.org/en-US/docs/Web/CSS/grid" } });
    expect(capture("  https://youtu.be/dQw4w9WgXcQ  ")).toMatchObject({ success: true, data: { type: "YOUTUBE", youtubeId: "dQw4w9WgXcQ" } });
    // A bare address is read as https.
    expect(capture("www.w3schools.com/css")).toMatchObject({ success: true, data: { type: "LINK", url: "https://www.w3schools.com/css", domain: "w3schools.com" } });
  });

  it("keeps anything else as text to sort out later", () => {
    expect(capture("Read chapter 5 of Eloquent JavaScript")).toMatchObject({ success: true, data: { type: "OTHER", title: "Read chapter 5 of Eloquent JavaScript", url: null } });
    expect(capture("TODO: revise heaps")).toMatchObject({ success: true, data: { type: "OTHER" } });
    const long = "a".repeat(250);
    expect(capture(long)).toMatchObject({ success: true, data: { type: "NOTE", description: long } });
    if (capture(long).success) expect(capture(long).data!.title.length).toBeLessThanOrEqual(81);
  });

  it("refuses empty input and addresses that aren't web pages", () => {
    expect(capture("   ").success).toBe(false);
    for (const bad of ["javascript:alert(1)", "data:text/html,<script>", "file:///etc/passwd", "mailto:someone@example.com"]) {
      const r = capture(bad);
      expect(r.success).toBe(false);
      if (!r.success) expect(r.error.issues[0].message).toBe("Only web links starting with http:// or https:// can be saved.");
    }
    expect(capture("x".repeat(2001)).success).toBe(false);
  });
});
