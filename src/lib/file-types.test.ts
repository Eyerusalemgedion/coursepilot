import { describe, expect, it } from "vitest";
import { cleanFileName, detectFileType, DOCX, formatBytes } from "./file-types";

const bytes = (...b: number[]) => new Uint8Array(b);

describe("detectFileType", () => {
  it("recognises the allowed types from their first bytes", () => {
    expect(detectFileType(new TextEncoder().encode("%PDF-1.7\n"))).toBe("application/pdf");
    expect(detectFileType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0))).toBe("image/png");
    expect(detectFileType(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("image/jpeg");
    expect(detectFileType(new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 "))).toBe("image/webp");
    expect(detectFileType(new TextEncoder().encode("PK\x03\x04....[Content_Types].xml....word/document.xml"))).toBe(DOCX);
  });

  it("refuses anything else, whatever it is called", () => {
    expect(detectFileType(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'>"))).toBeNull();
    expect(detectFileType(new TextEncoder().encode("<html><script>"))).toBeNull();
    expect(detectFileType(bytes(0x4d, 0x5a, 0x90))).toBeNull(); // Windows .exe
    expect(detectFileType(new TextEncoder().encode("RIFF\0\0\0\0WAVEfmt "))).toBeNull();
    expect(detectFileType(bytes())).toBeNull();
    // Any other ZIP (PowerPoint, a zipped folder) is not a Word file.
    expect(detectFileType(new TextEncoder().encode("PK\x03\x04....ppt/presentation.xml"))).toBeNull();
  });

  it("accepts plain text and Markdown only by name and only when it really is text", () => {
    const text = new TextEncoder().encode("# Week 3\n\n- recursion\tnotes\r\n");
    expect(detectFileType(text, "notes.txt")).toBe("text/plain");
    expect(detectFileType(text, "Notes.MD")).toBe("text/markdown");
    expect(detectFileType(text, "notes.markdown")).toBe("text/markdown");
    expect(detectFileType(new TextEncoder().encode("ሰላም አማርኛ"), "amharic.txt")).toBe("text/plain");
    // Without a text name it is not accepted, and other names stay refused.
    expect(detectFileType(text)).toBeNull();
    expect(detectFileType(text, "page.html")).toBeNull();
    expect(detectFileType(new TextEncoder().encode("<svg/>"), "drawing.svg")).toBeNull();
    // A program or binary renamed to .txt is refused: NUL bytes, invalid UTF-8.
    expect(detectFileType(bytes(0x4d, 0x5a, 0x90, 0x00), "virus.txt")).toBeNull();
    expect(detectFileType(bytes(0xc3, 0x28), "broken.txt")).toBeNull();
    expect(detectFileType(bytes(), "empty.txt")).toBeNull();
    // A real PDF called .txt is still a PDF.
    expect(detectFileType(new TextEncoder().encode("%PDF-1.7\n"), "notes.txt")).toBe("application/pdf");
  });
});

describe("cleanFileName", () => {
  it("keeps only the base name without control characters", () => {
    expect(cleanFileName("C:\\fakepath\\receipt.pdf", "file")).toBe("receipt.pdf");
    expect(cleanFileName("../../etc/passwd", "file")).toBe("passwd");
    expect(cleanFileName('bad"\nname.png', "file")).toBe("badname.png");
    expect(cleanFileName("   ", "file")).toBe("file");
  });
});

describe("formatBytes", () => {
  it("is readable", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(42 * 1024)).toBe("42 KB");
    expect(formatBytes(2.5 * 1024 * 1024)).toBe("2.5 MB");
  });
});
