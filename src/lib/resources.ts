// Library helpers (Phase 3, L4). Pure functions, no network: CoursePilot never
// fetches a saved page or thumbnail (ADR-037), it only reads the URL text.

export const RESOURCE_TYPES = ["LINK", "YOUTUBE", "BOOK", "COURSE", "NOTE", "FILE", "OTHER"] as const;
export type ResourceTypeName = (typeof RESOURCE_TYPES)[number];
/** Types saved by typing (L4). FILE entries are created only by uploading. */
export const TYPED_RESOURCE_TYPES = ["LINK", "YOUTUBE", "BOOK", "COURSE", "NOTE", "OTHER"] as const satisfies readonly ResourceTypeName[];

export const RESOURCE_TYPE_LABELS: Record<ResourceTypeName, string> = {
  LINK: "Link",
  YOUTUBE: "YouTube video",
  BOOK: "Book",
  COURSE: "Online course",
  NOTE: "Note",
  FILE: "File",
  OTHER: "Other",
};

/** Plural labels for the filter tabs. */
export const RESOURCE_TYPE_PLURALS: Record<ResourceTypeName, string> = {
  LINK: "Links",
  YOUTUBE: "Videos",
  BOOK: "Books",
  COURSE: "Courses",
  NOTE: "Notes",
  FILE: "Files",
  OTHER: "Other",
};

export const MAX_URL_LENGTH = 2000;

/** A normalised http(s) URL, or null for anything else (javascript:, data:, ftp:, garbage). */
export function parseWebUrl(input: string): URL | null {
  const value = input.trim();
  if (value === "" || value.length > MAX_URL_LENGTH) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname || url.username || url.password) return null;
    return url;
  } catch {
    return null;
  }
}

/** "www.example.com" -> "example.com". Shown on tiles instead of a fetched preview. */
export function displayDomain(url: URL): string {
  return url.hostname.replace(/^www\./i, "").toLowerCase();
}

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com"]);

/**
 * The video ID from a YouTube URL, or null. Handles watch?v=, youtu.be/,
 * /shorts/, /embed/, /live/ and /v/. Playlists and channels have no single
 * video ID, so they return null (they can still be saved as links).
 */
export function youtubeVideoId(url: URL): string | null {
  const host = url.hostname.toLowerCase();
  let id: string | null = null;
  if (host === "youtu.be") {
    id = url.pathname.split("/")[1] ?? null;
  } else if (YOUTUBE_HOSTS.has(host)) {
    if (url.pathname === "/watch") id = url.searchParams.get("v");
    else {
      const m = url.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?#]+)/);
      id = m ? m[1] : null;
    }
  }
  return id && YOUTUBE_ID.test(id) ? id : null;
}

/** A readable fallback title when the student leaves the title empty: "example.com/guide/grid". */
export function titleFromUrl(url: URL): string {
  const path = decodeURIComponentSafe(url.pathname).replace(/\/+$/, "");
  return `${displayDomain(url)}${path}`.slice(0, 200);
}

function decodeURIComponentSafe(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

// Uploaded files (L5, ADR-038).

export const LIBRARY_MAX_FILE_BYTES = 20 * 1024 * 1024;
/** For the file picker only; the server checks the bytes (detectFileType). */
export const LIBRARY_FILE_ACCEPT = ".pdf,.docx,.png,.jpg,.jpeg,.webp,.txt,.md,.markdown";

export type TextStatusName = "READING" | "READ" | "NO_TEXT" | "FAILED" | "NOT_READ";

/**
 * Reading runs in the background after the upload (after(), ADR-035). If the
 * server restarts in the middle, the row stays READING forever; after this
 * long it is shown as failed so the student can try again.
 */
export const READING_GIVE_UP_MS = 10 * 60 * 1000;

export function shownTextStatus(status: TextStatusName, updatedAt: Date | null, now: Date = new Date()): TextStatusName {
  if (status === "READING" && (!updatedAt || now.getTime() - updatedAt.getTime() > READING_GIVE_UP_MS)) return "FAILED";
  return status;
}

export const TEXT_STATUS_LABELS: Record<TextStatusName, string> = {
  READING: "Reading the text…",
  READ: "Text ready",
  NO_TEXT: "No text found",
  FAILED: "Couldn't read the text",
  NOT_READ: "Text not read",
};

export function textStatusHint(status: TextStatusName, isImage: boolean): string {
  switch (status) {
    case "READING":
      return "This usually takes a few seconds. You can leave this page.";
    case "READ":
      return "Read without AI. Only you can see it.";
    case "NO_TEXT":
      return "The file has no text layer, for example a scanned PDF. Reading scans needs AI, which comes later.";
    case "FAILED":
      return "Your file is saved and safe. Only reading its text went wrong.";
    case "NOT_READ":
      return isImage ? "Reading text in images needs AI, which comes later. The image itself is saved." : "This type of file isn't read.";
  }
}

/** A note's Markdown text may be long (H4, ADR-040); other entries' descriptions stay short. */
export const NOTE_MAX_LENGTH = 50_000;
export const DESCRIPTION_MAX_LENGTH = 5000;
