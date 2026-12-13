import { readFileForUser } from "@/modules/files/service";
import { EXTENSIONS, type DetectedType } from "@/lib/file-types";
import { getCurrentUser } from "@/server/session";

// The only way to get a stored file (ADR-033). It checks the signed-in student
// owns the file; anyone else, signed in or not, gets the same 404, so the
// route doesn't reveal which file ids exist.
export async function GET(_request: Request, ctx: RouteContext<"/api/files/[fileId]">) {
  const user = await getCurrentUser();
  const { fileId } = await ctx.params;
  const file = user && /^[A-Za-z0-9]{1,64}$/.test(fileId) ? await readFileForUser(user.id, fileId) : null;
  if (!file) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

  const type = file.mimeType as DetectedType;
  // Images open in the browser; PDFs, Word, text and Markdown files download, so nothing in them runs on our site.
  const disposition = type.startsWith("image/") ? "inline" : "attachment";
  const asciiName = file.originalName.replace(/[^\x20-\x7e]/g, "_").replace(/[\\"]/g, "_") || `file.${EXTENSIONS[type]}`;
  return new Response(new Uint8Array(file.bytes), {
    headers: {
      // Text files are UTF-8 (checked on upload); saying so stops browsers guessing.
      "Content-Type": type.startsWith("text/") ? `${type}; charset=utf-8` : type,
      "Content-Length": String(file.bytes.length),
      "Content-Disposition": `${disposition}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(file.originalName)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      "Cross-Origin-Resource-Policy": "same-origin",
      "Referrer-Policy": "no-referrer",
    },
  });
}
