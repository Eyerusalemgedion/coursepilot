import "server-only";
import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";
import { DOCX } from "@/lib/file-types";
import { MAX_TEXT_CHARS } from "@/lib/text-limits";

// Reads the text inside PDFs, Word, plain text and Markdown files with ordinary
// parsers, no AI (O8c, L5).
// Scanned PDFs and photos have no text layer, so they need AI (I5) later.

export { MAX_TEXT_CHARS };
const MAX_PDF_PAGES = 30;
// A Word file is a ZIP; refuse ones that would unpack to more than this ("zip bomb").
const MAX_UNZIPPED_BYTES = 50 * 1024 * 1024;

export type TextResult = { status: "READ"; text: string } | { status: "NO_TEXT" | "FAILED" | "NOT_READ" };

function tidy(text: string) {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, MAX_TEXT_CHARS);
}

/** Sum of the unpacked sizes listed in a ZIP's central directory, or null if it can't be read. */
export function unzippedSize(bytes: Uint8Array): number | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // End of central directory record: signature 0x06054b50, within the last 64 KB + 22 bytes.
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65_557); i--) {
    if (view.getUint32(i, true) !== 0x06054b50) continue;
    const entries = view.getUint16(i + 10, true);
    let p = view.getUint32(i + 16, true);
    let total = 0;
    for (let n = 0; n < entries; n++) {
      if (p + 46 > bytes.length || view.getUint32(p, true) !== 0x02014b50) return null;
      const size = view.getUint32(p + 24, true);
      // 0xFFFFFFFF means ZIP64 (sizes over 4 GB): far too big for a Word file.
      if (size === 0xffffffff) return Number.POSITIVE_INFINITY;
      total += size;
      p += 46 + view.getUint16(p + 28, true) + view.getUint16(p + 30, true) + view.getUint16(p + 32, true);
    }
    return total;
  }
  return null;
}

export async function readText(bytes: Uint8Array, mimeType: string): Promise<TextResult> {
  try {
    if (mimeType === "application/pdf") {
      // pdf.js 6 (bundled by unpdf) never compiles code from the file, and scripts in PDFs aren't run.
      const pdf = await getDocumentProxy(new Uint8Array(bytes));
      try {
        const pages = Array.from({ length: Math.min(pdf.numPages, MAX_PDF_PAGES) }, (_, i) => i + 1);
        const { text } = await extractText(pdf, { mergePages: true, pages });
        const clean = tidy(text);
        return clean.length >= 3 ? { status: "READ", text: clean } : { status: "NO_TEXT" };
      } finally {
        await pdf.loadingTask.destroy();
      }
    }
    if (mimeType === DOCX) {
      const size = unzippedSize(bytes);
      if (size === null || size > MAX_UNZIPPED_BYTES) return { status: "FAILED" };
      const { value } = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
      const clean = tidy(value);
      return clean ? { status: "READ", text: clean } : { status: "NO_TEXT" };
    }
    if (mimeType === "text/plain" || mimeType === "text/markdown") {
      // Kept as written (indentation matters in Markdown); only line endings are tidied.
      const clean = new TextDecoder("utf-8").decode(bytes).replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim().slice(0, MAX_TEXT_CHARS);
      return clean ? { status: "READ", text: clean } : { status: "NO_TEXT" };
    }
    return { status: "NOT_READ" };
  } catch (error) {
    console.error("Reading text from a file failed:", error instanceof Error ? error.message : "unknown error");
    return { status: "FAILED" };
  }
}
