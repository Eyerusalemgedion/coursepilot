import { describe, expect, it } from "vitest";
import { READING_GIVE_UP_MS, shownTextStatus } from "./resources";

describe("shownTextStatus", () => {
  it("shows a read stuck for too long as failed, so Try again appears", () => {
    const now = new Date("2026-12-13T12:00:00Z");
    expect(shownTextStatus("READING", new Date(now.getTime() - 1000), now)).toBe("READING");
    expect(shownTextStatus("READING", new Date(now.getTime() - READING_GIVE_UP_MS - 1), now)).toBe("FAILED");
    expect(shownTextStatus("READING", null, now)).toBe("FAILED");
    expect(shownTextStatus("READ", new Date(0), now)).toBe("READ");
  });
});
