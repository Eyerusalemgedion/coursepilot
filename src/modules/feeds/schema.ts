import * as z from "zod";

export const AddFeedSchema = z.object({
  url: z
    .string()
    .trim()
    .min(1, { error: "Paste your calendar link." })
    .max(2000, { error: "That link is too long." })
    .pipe(z.url({ error: "That doesn't look like a link. It should start with https://." })),
});

/** "moodle.example.edu", and whether the link looks like Moodle's calendar export. */
export function describeFeedUrl(url: string): { label: string; isMoodle: boolean } {
  const u = new URL(url);
  return { label: u.hostname, isMoodle: /\/calendar\/export_execute\.php$/i.test(u.pathname) };
}
