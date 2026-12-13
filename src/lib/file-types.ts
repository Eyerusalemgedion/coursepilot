// Which kind of file this really is, read from its first bytes ("magic
// numbers"), never from the file name or what the browser says. A file renamed
// from .exe to .pdf is still refused.
export type DetectedType = "application/pdf" | "image/png" | "image/jpeg" | "image/webp" | typeof DOCX | "text/plain" | "text/markdown";

export const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/**
 * Plain text has no magic number, so it is accepted only when the name ends in
 * .txt, .md or .markdown AND every byte is valid UTF-8 with no control
 * characters other than tab, line breaks and form feed. A program or a Word
 * file renamed to .txt fails that test.
 */
function textType(bytes: Uint8Array, name: string | undefined): DetectedType | null {
  const ext = name?.toLowerCase().match(/\.([a-z]+)$/)?.[1];
  const type = ext === "txt" ? "text/plain" : ext === "md" || ext === "markdown" ? "text/markdown" : null;
  if (!type || bytes.length === 0) return null;
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
  return /[\u0000-\u0008\u000b\u000e-\u001f\u007f]/.test(text) ? null : type;
}

/** The file's real type, or null. `name` is only used to tell plain text from Markdown. */
export function detectFileType(bytes: Uint8Array, name?: string): DetectedType | null {
  const starts = (sig: number[], at = 0) => sig.every((b, i) => bytes[at + i] === b);
  if (starts([0x25, 0x50, 0x44, 0x46, 0x2d])) return "application/pdf"; // %PDF-
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (starts([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (starts([0x52, 0x49, 0x46, 0x46]) && starts([0x57, 0x45, 0x42, 0x50], 8)) return "image/webp"; // RIFF....WEBP
  // A Word file is a ZIP archive; its file list (stored as plain text) names word/document.xml.
  if (starts([0x50, 0x4b, 0x03, 0x04]) && new TextDecoder("latin1").decode(bytes).includes("word/document.xml")) return DOCX;
  return textType(bytes, name);
}

export function isImageType(type: string) {
  return type.startsWith("image/");
}

export const FILE_TYPE_LABELS: Record<DetectedType, string> = {
  "application/pdf": "PDF",
  "image/png": "PNG image",
  "image/jpeg": "JPEG image",
  "image/webp": "WebP image",
  [DOCX]: "Word document",
  "text/plain": "Text file",
  "text/markdown": "Markdown file",
};

export const EXTENSIONS: Record<DetectedType, string> = {
  "application/pdf": "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  [DOCX]: "docx",
  "text/plain": "txt",
  "text/markdown": "md",
};

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

/** A safe label from a user's file name: no folders, no control characters, at most 120 characters. */
export function cleanFileName(name: string, fallback: string) {
  const base = name.split(/[\\/]/).pop() ?? "";
  const cleaned = base.replace(/[\u0000-\u001f\u007f"]/g, "").trim().slice(0, 120);
  return cleaned || fallback;
}
