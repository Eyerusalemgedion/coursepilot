import { describe, expect, it } from "vitest";
import { PUBLIC_FEATURES, SECTIONS } from "./navigation";

describe("PUBLIC_FEATURES", () => {
  it("lists every product section except the dashboard and settings", () => {
    expect(PUBLIC_FEATURES.map((s) => s.slug)).not.toContain("dashboard");
    expect(PUBLIC_FEATURES.map((s) => s.slug)).not.toContain("settings");
    expect(PUBLIC_FEATURES).toHaveLength(SECTIONS.length - 2);
  });

  it("keeps each section's real status, so the landing page can't call a planned feature available", () => {
    for (const f of PUBLIC_FEATURES) expect(f.status).toBe(SECTIONS.find((s) => s.slug === f.slug)!.status);
  });
});
