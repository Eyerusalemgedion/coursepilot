import * as z from "zod";
import { DESCRIPTION_MAX_LENGTH, displayDomain, MAX_URL_LENGTH, NOTE_MAX_LENGTH, parseWebUrl, RESOURCE_TYPES, titleFromUrl, TYPED_RESOURCE_TYPES, youtubeVideoId } from "@/lib/resources";

// One form for every Library entry type. Rules per type:
// - LINK and COURSE need a web address; BOOK and OTHER may have one; NOTE has none.
// - YOUTUBE needs a link to one video. A LINK that points to a YouTube video is
//   saved as YOUTUBE, so the tile says what it is.
// - The title may be left empty when there is a web address: it then becomes
//   "domain/path". Nothing is fetched from the web (ADR-037).

export const ResourceFormSchema = z
  .object({
    // FILE is not accepted here: files are uploaded (FileDetailsSchema) and never change type.
    type: z.enum(TYPED_RESOURCE_TYPES, { error: "Please choose what you are saving." }),
    title: z.string().trim().max(200, { error: "Title must be 200 characters or fewer." }),
    url: z.string().trim().max(MAX_URL_LENGTH, { error: `Web address must be ${MAX_URL_LENGTH} characters or fewer.` }),
    author: z.string().trim().max(150, { error: "Must be 150 characters or fewer." }),
    description: z.string().trim().max(NOTE_MAX_LENGTH, { error: "Must be 50,000 characters or fewer for a note, 5,000 for anything else." }),
  })
  .transform((v, ctx) => {
    // A note's text is Markdown and may be long (H4, ADR-040); other descriptions stay short.
    if (v.type !== "NOTE" && v.description.length > DESCRIPTION_MAX_LENGTH) {
      ctx.addIssue({ code: "custom", path: ["description"], message: "Must be 5,000 characters or fewer." });
      return z.NEVER;
    }
    const needsUrl = v.type === "LINK" || v.type === "COURSE" || v.type === "YOUTUBE";
    const url = v.type === "NOTE" || v.url === "" ? null : parseWebUrl(v.url);
    if (v.type !== "NOTE" && v.url !== "" && !url) {
      ctx.addIssue({ code: "custom", path: ["url"], message: "Use a full web address starting with http:// or https://." });
      return z.NEVER;
    }
    if (needsUrl && !url) {
      ctx.addIssue({ code: "custom", path: ["url"], message: "Add the web address." });
      return z.NEVER;
    }
    const videoId = url ? youtubeVideoId(url) : null;
    if (v.type === "YOUTUBE" && !videoId) {
      ctx.addIssue({ code: "custom", path: ["url"], message: "That isn't a link to one YouTube video. Save playlists and channels as a link." });
      return z.NEVER;
    }
    const type = v.type === "LINK" && videoId ? "YOUTUBE" : v.type;
    const title = v.title || (url ? titleFromUrl(url) : "");
    if (!title) {
      ctx.addIssue({ code: "custom", path: ["title"], message: v.type === "NOTE" ? "Give the note a title." : "Title is required." });
      return z.NEVER;
    }
    if (v.type === "NOTE" && !v.description) {
      ctx.addIssue({ code: "custom", path: ["description"], message: "Write the note." });
      return z.NEVER;
    }
    return {
      type,
      title,
      url: url ? url.toString() : null,
      domain: url ? displayDomain(url) : null,
      youtubeId: type === "YOUTUBE" ? videoId : null,
      author: type === "BOOK" || type === "COURSE" ? v.author || null : null,
      description: v.description || null,
    };
  });
export type ResourceInput = z.output<typeof ResourceFormSchema>;
export const RESOURCE_FIELDS = ["type", "title", "url", "author", "description"] as const;

/**
 * Title and description of an uploaded file (L5). An empty title becomes the
 * file's name without its extension (the service fills it in).
 */
export const FileDetailsSchema = z.object({
  title: z.string().trim().max(200, { error: "Title must be 200 characters or fewer." }),
  description: z.string().trim().max(5000, { error: "Must be 5,000 characters or fewer." }),
});
export type FileDetailsInput = z.output<typeof FileDetailsSchema>;

/** "Week 3 notes.pdf" -> "Week 3 notes". */
export function titleFromFileName(name: string) {
  const stem = name.replace(/\.[A-Za-z0-9]{1,8}$/, "").trim();
  return (stem || name).slice(0, 200);
}

/** A link target picked from a list: "space:<id>", "course:<id>" or "topic:<id>". */
export const LinkTargetSchema = z
  .string()
  .regex(/^(space|course|topic):[A-Za-z0-9]{1,64}$/, { error: "Choose where to link it." })
  .transform((v) => {
    const [kind, id] = v.split(":") as ["space" | "course" | "topic", string];
    return { kind, id };
  });
export type LinkTarget = z.output<typeof LinkTargetSchema>;

export const LibraryFilterSchema = z.object({
  type: z.enum(RESOURCE_TYPES).optional().catch(undefined),
  q: z.string().trim().max(100).optional().catch(undefined),
});

// Quick Capture (L6): one box on the dashboard. A web address becomes a link
// (or a YouTube video); anything else is kept as text to sort out later. A
// bare "example.com/page" is read as https. Nothing is fetched (ADR-037).
const BARE_DOMAIN = /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(?::\d{1,5})?(\/\S*)?$/i;
// Addresses that aren't web pages are refused rather than kept as text, so it's clear they weren't saved as links.
const OTHER_SCHEME = /^(javascript|data|vbscript|file|ftp|mailto|tel|blob):/i;

export const QuickCaptureSchema = z
  .string()
  .trim()
  .min(1, { error: "Paste a link or type something to save." })
  .max(MAX_URL_LENGTH, { error: `Keep it to ${MAX_URL_LENGTH.toLocaleString("en")} characters, or add a note in the Library.` })
  .transform((text, ctx): ResourceInput => {
    const url = parseWebUrl(text) ?? (BARE_DOMAIN.test(text) ? parseWebUrl(`https://${text}`) : null);
    if (url) {
      const link = ResourceFormSchema.safeParse({ type: "LINK", title: "", url: url.toString(), author: "", description: "" });
      if (link.success) return link.data;
    }
    if (OTHER_SCHEME.test(text)) {
      ctx.addIssue({ code: "custom", message: "Only web links starting with http:// or https:// can be saved." });
      return z.NEVER;
    }
    if (text.length <= 200) return { type: "OTHER", title: text, url: null, domain: null, youtubeId: null, author: null, description: null };
    return { type: "NOTE", title: `${text.slice(0, 80).trimEnd()}…`, url: null, domain: null, youtubeId: null, author: null, description: text };
  });
