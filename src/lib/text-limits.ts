// How much text CoursePilot reads from an uploaded file (O8c, L5). Shared by
// the reader and by AI summaries, which say when a summary covers only the
// first part of a long file (ADR-043).
export const MAX_TEXT_CHARS = 20_000;
