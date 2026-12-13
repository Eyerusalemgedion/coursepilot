import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Markdown } from "./markdown";

const html = (md: string) => renderToStaticMarkup(<Markdown>{md}</Markdown>);

describe("Markdown (ADR-040)", () => {
  it("renders headings from level 4, lists, emphasis, code and tables", () => {
    const out = html("# Big idea\n\n- **one**\n- `two`\n\n| a | b |\n|---|---|\n| 1 | 2 |");
    expect(out).toContain("<h4");
    expect(out).not.toContain("<h1");
    expect(out).toContain("<strong>one</strong>");
    expect(out).toContain("<code");
    expect(out).toContain("<table");
  });

  it("shows raw HTML as text instead of running or dropping it", () => {
    const out = html('Use <div> for layout.\n\n<script>alert("x")</script>\n\n<img src=x onerror=alert(1)>');
    expect(out).not.toContain("<script");
    expect(out).not.toContain("<img");
    expect(out).not.toContain("<div>");
    expect(out).toContain("&lt;div&gt;");
    expect(out).toContain("&lt;script&gt;");
  });

  it("drops unsafe link targets and never loads images", () => {
    const out = html("[click](javascript:alert(1)) [ok](https://example.com) ![diagram](https://example.com/d.png)");
    expect(out).not.toContain("javascript:");
    expect(out).toContain('href="https://example.com"');
    expect(out).toContain('rel="noopener noreferrer nofollow"');
    expect(out).not.toContain("<img");
    expect(out).toContain("Picture: diagram");
  });

  it("keeps the line breaks of notes written as plain text", () => {
    expect(html("first line\nsecond line")).toContain("<br/>");
  });

  it("keeps Amharic text as written", () => {
    expect(html("**ሰላም** ዓለም፡ ትምህርት።")).toContain("<strong>ሰላም</strong> ዓለም፡ ትምህርት።");
  });
});
