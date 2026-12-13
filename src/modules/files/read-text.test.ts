import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DOCX } from "@/lib/file-types";
import { readText, unzippedSize } from "./read-text";

const fixture = (name: string) => new Uint8Array(readFileSync(path.join(__dirname, "fixtures", name)));

describe("readText (no AI)", () => {
  it("reads the text of a PDF", async () => {
    expect(await readText(fixture("text.pdf"), "application/pdf")).toEqual({ status: "READ", text: "CS401 lab schedule for 3rd year students" });
  });

  it("says when a PDF has no text layer, like a scan", async () => {
    expect(await readText(fixture("no-text.pdf"), "application/pdf")).toEqual({ status: "NO_TEXT" });
  });

  it("reads plain text and Markdown as written, keeping indentation", async () => {
    const md = new TextEncoder().encode("\uFEFF# Recursion\r\n\n    base case first\r\n");
    expect(await readText(md, "text/markdown")).toEqual({ status: "READ", text: "# Recursion\n\n    base case first" });
    expect(await readText(new TextEncoder().encode("  \n "), "text/plain")).toEqual({ status: "NO_TEXT" });
  });

  it("does not read images (they need AI)", async () => {
    expect(await readText(new Uint8Array([0x89, 0x50]), "image/png")).toEqual({ status: "NOT_READ" });
  });

  it("reads the text of a Word file", async () => {
    expect(await readText(fixture("text.docx"), DOCX)).toEqual({ status: "READ", text: "Notice to all 3rd year students\n\nCS401 midterm moved." });
  });

  it("refuses a Word file that would unpack to something huge", async () => {
    const bomb = fixture("bomb.docx");
    expect(bomb.length).toBeLessThan(100_000);
    expect(unzippedSize(bomb)).toBe(60 * 1024 * 1024);
    expect(await readText(bomb, DOCX)).toEqual({ status: "FAILED" });
  });

  it("doesn't try photos and fails safely on broken files", async () => {
    expect(await readText(new Uint8Array([0xff, 0xd8, 0xff]), "image/jpeg")).toEqual({ status: "NOT_READ" });
    expect(await readText(new TextEncoder().encode("%PDF-1.4 garbage"), "application/pdf")).toEqual({ status: "FAILED" });
    expect(await readText(new TextEncoder().encode("PK\x03\x04 word/document.xml"), DOCX)).toEqual({ status: "FAILED" });
  });
});
