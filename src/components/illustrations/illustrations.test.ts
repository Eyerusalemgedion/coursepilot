import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EMPTY_ILLUSTRATIONS, SetupHero } from "./illustrations";

describe("illustrations", () => {
  it("spot illustrations are decorative and use only theme tokens", () => {
    for (const [name, Component] of Object.entries(EMPTY_ILLUSTRATIONS)) {
      const svg = renderToStaticMarkup(createElement(Component));
      expect(svg, name).toContain('aria-hidden="true"');
      // No raw colours: every fill/stroke is a CSS variable or "none".
      const colours = [...svg.matchAll(/(?:fill|stroke)="([^"]+)"/g)].map((m) => m[1]);
      expect(colours.length, name).toBeGreaterThan(0);
      for (const value of colours) expect(value, `${name}: ${value}`).toMatch(/^(var\(--[a-z0-9-]+\)|none)$/);
    }
  });

  it("the setup hero is labelled for screen readers", () => {
    const svg = renderToStaticMarkup(createElement(SetupHero));
    expect(svg).toContain('role="img"');
    expect(svg).toMatch(/aria-label="[^"]+"/);
  });
});
