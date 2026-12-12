// Library helpers (Phase 3, L4). Pure functions, no network: CoursePilot never
// fetches a saved page or thumbnail (ADR-037), it only reads the URL text.

export const RESOURCE_TYPES = ["LINK", "YOUTUBE", "BOOK", "COURSE", "NOTE", "OTHER"] as const;
export type ResourceTypeName = (typeof RESOURCE_TYPES)[number];

export const RESOURCE_TYPE_LABELS: Record<ResourceTypeName, string> = {
  LINK: "Link",
  YOUTUBE: "YouTube video",
  BOOK: "Book",
  COURSE: "Online course",
  NOTE: "Note",
  OTHER: "Other",
};

/** Plural labels for the filter tabs. */
export const RESOURCE_TYPE_PLURALS: Record<ResourceTypeName, string> = {
  LINK: "Links",
  YOUTUBE: "Videos",
  BOOK: "Books",
  COURSE: "Courses",
  NOTE: "Notes",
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
