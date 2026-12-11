import * as z from "zod";

export const UpdateCourseSchema = z.object({
  id: z.string().min(1),
  included: z.boolean(),
  courseId: z
    .string()
    .trim()
    .transform((v) => v || null)
    .nullable(),
});

/** Messages for /settings?classroom=<outcome> after Google sends the student back. */
export const CONNECT_MESSAGES: Record<string, { tone: "success" | "error"; text: string }> = {
  connected: { tone: "success", text: "Google Classroom is connected. Your courses are listed below; choose which to include." },
  denied: { tone: "error", text: "You didn't allow access, so nothing was connected." },
  expired: { tone: "error", text: "That sign-in took too long or was already used. Press Connect Google Classroom again." },
  "missing-scopes": {
    tone: "error",
    text: "CoursePilot needs all three Classroom permissions (courses, announcements, your coursework) to work. Connect again and leave them ticked.",
  },
  failed: { tone: "error", text: "Connecting to Google didn't work. Try again in a moment." },
  unavailable: { tone: "error", text: "Google Classroom isn't set up on this CoursePilot server." },
};
