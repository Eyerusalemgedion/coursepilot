import { describe, expect, it } from "vitest";
import { displayDomain, parseWebUrl, titleFromUrl, youtubeVideoId } from "./resources";

const yt = (s: string) => youtubeVideoId(parseWebUrl(s)!);

describe("parseWebUrl", () => {
  it("accepts only http and https web addresses", () => {
    expect(parseWebUrl("https://developer.mozilla.org/en-US/docs/Web/CSS")?.hostname).toBe("developer.mozilla.org");
    expect(parseWebUrl("  http://example.com  ")).not.toBeNull();
    for (const bad of ["javascript:alert(1)", "data:text/html,hi", "ftp://example.com", "example.com", "", "https://user:pw@example.com", `https://example.com/${"a".repeat(2001)}`]) {
      expect(parseWebUrl(bad), bad).toBeNull();
    }
  });
  it("shows a short domain and a fallback title", () => {
    const url = parseWebUrl("https://www.Example.com/guide/css%20grid/")!;
    expect(displayDomain(url)).toBe("example.com");
    expect(titleFromUrl(url)).toBe("example.com/guide/css grid");
  });
});

describe("youtubeVideoId", () => {
  it("reads the common YouTube URL shapes", () => {
    expect(yt("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s")).toBe("dQw4w9WgXcQ");
    expect(yt("https://youtu.be/dQw4w9WgXcQ?si=abc")).toBe("dQw4w9WgXcQ");
    expect(yt("https://m.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(yt("https://www.youtube.com/shorts/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(yt("https://www.youtube.com/embed/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
  });
  it("returns null for playlists, channels, look-alike hosts and bad IDs", () => {
    expect(yt("https://www.youtube.com/playlist?list=PL123")).toBeNull();
    expect(yt("https://www.youtube.com/@channel")).toBeNull();
    expect(yt("https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(yt("https://www.youtube.com/watch?v=short")).toBeNull();
    expect(yt("https://example.com/watch?v=dQw4w9WgXcQ")).toBeNull();
  });
});
