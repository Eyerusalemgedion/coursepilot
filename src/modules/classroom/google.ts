import "server-only";
import * as z from "zod";
import type { GoogleConfig } from "@/server/env";

// The only file that talks to Google. Read-only Classroom access (ADR-027):
// the student's active courses, their announcements and their own coursework.
// Everything Google returns is checked with Zod before it is used.

export const CLASSROOM_SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/classroom.courses.readonly",
  "https://www.googleapis.com/auth/classroom.announcements.readonly",
  "https://www.googleapis.com/auth/classroom.coursework.me.readonly",
] as const;

/** A sentence the student can act on. */
export class GoogleProblem extends Error {
  constructor(
    readonly reason: string,
    /** True when the student has to connect again (access revoked or expired). */
    readonly reconnect = false,
  ) {
    super(reason);
  }
}

const TIMEOUT_MS = 15_000;

const Material = z.looseObject({
  driveFile: z.looseObject({ driveFile: z.looseObject({ title: z.string().optional() }).optional() }).optional(),
  link: z.looseObject({ title: z.string().optional(), url: z.string().optional() }).optional(),
  youtubeVideo: z.looseObject({ title: z.string().optional() }).optional(),
  form: z.looseObject({ title: z.string().optional() }).optional(),
});

export const ClassroomCourseSchema = z.looseObject({
  id: z.string(),
  name: z.string(),
  section: z.string().optional(),
  courseState: z.string().optional(),
});
export type GoogleCourse = z.infer<typeof ClassroomCourseSchema>;

export const ClassroomAnnouncementSchema = z.looseObject({
  id: z.string(),
  text: z.string().default(""),
  alternateLink: z.string().optional(),
  creationTime: z.string(),
  updateTime: z.string().optional(),
  materials: z.array(Material).optional(),
});
export type GoogleAnnouncement = z.infer<typeof ClassroomAnnouncementSchema>;

export const ClassroomCourseWorkSchema = z.looseObject({
  id: z.string(),
  title: z.string().default(""),
  description: z.string().optional(),
  alternateLink: z.string().optional(),
  workType: z.string().optional(),
  creationTime: z.string(),
  dueDate: z.looseObject({ year: z.number(), month: z.number(), day: z.number() }).optional(),
  dueTime: z.looseObject({ hours: z.number().optional(), minutes: z.number().optional() }).optional(),
  materials: z.array(Material).optional(),
});
export type GoogleCourseWork = z.infer<typeof ClassroomCourseWorkSchema>;

export type MaterialInfo = z.infer<typeof Material>;

/** The interface the service uses, so tests can swap in a fake Google. */
export type GoogleApi = {
  exchangeCode(code: string, codeVerifier: string): Promise<{ refreshToken: string; scopes: string[]; email: string }>;
  accessToken(refreshToken: string): Promise<string>;
  listCourses(accessToken: string): Promise<GoogleCourse[]>;
  listAnnouncements(accessToken: string, courseId: string): Promise<GoogleAnnouncement[]>;
  listCourseWork(accessToken: string, courseId: string): Promise<GoogleCourseWork[]>;
  revoke(refreshToken: string): Promise<void>;
};

export function authorizationUrl(cfg: GoogleConfig, state: string, codeChallenge: string): string {
  const url = new URL(cfg.authorizeUrl);
  url.search = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: cfg.redirectUri,
    response_type: "code",
    scope: CLASSROOM_SCOPES.join(" "),
    access_type: "offline", // gives a refresh token, so syncing works later
    prompt: "consent", // always returns a refresh token, also when reconnecting
    state,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
  }).toString();
  return url.toString();
}

async function call(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
  } catch {
    throw new GoogleProblem("Couldn't reach Google. Try again later.");
  }
}

const TokenResponse = z.looseObject({
  access_token: z.string(),
  refresh_token: z.string().optional(),
  scope: z.string().default(""),
  id_token: z.string().optional(),
});

/** The email inside an ID token. It came straight from Google's token endpoint over TLS, so its signature needn't be checked (OpenID Connect Core 3.1.3.7). */
function emailFromIdToken(idToken: string | undefined): string {
  if (!idToken) return "";
  try {
    const payload = JSON.parse(Buffer.from(idToken.split(".")[1], "base64url").toString("utf8"));
    return typeof payload.email === "string" ? payload.email : "";
  } catch {
    return "";
  }
}

export function googleApi(cfg: GoogleConfig): GoogleApi {
  async function token(params: Record<string, string>) {
    const res = await call(cfg.tokenUrl, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: cfg.clientId, client_secret: cfg.clientSecret, ...params }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (body?.error === "invalid_grant") {
        throw new GoogleProblem("Google no longer accepts CoursePilot's access (it was removed or expired). Connect Google Classroom again.", true);
      }
      throw new GoogleProblem(`Google refused the sign-in (${body?.error ?? res.status}). Try connecting again.`);
    }
    const parsed = TokenResponse.safeParse(body);
    if (!parsed.success) throw new GoogleProblem("Google sent an answer CoursePilot didn't understand. Try again.");
    return parsed.data;
  }

  async function get<T>(accessToken: string, path: string, params: Record<string, string>, schema: z.ZodType<T>, key: string): Promise<T[]> {
    const items: T[] = [];
    let pageToken = "";
    for (let page = 0; page < 5; page++) {
      const url = new URL(`${cfg.classroomUrl}${path}`);
      url.search = new URLSearchParams({ ...params, ...(pageToken ? { pageToken } : {}) }).toString();
      const res = await call(url.toString(), { headers: { authorization: `Bearer ${accessToken}` } });
      const body = await res.json().catch(() => ({}));
      if (res.status === 401) throw new GoogleProblem("Google no longer accepts CoursePilot's access. Connect Google Classroom again.", true);
      if (res.status === 403) {
        throw new GoogleProblem(
          "Google refused access to Classroom. If you use a school account, your school may not allow outside apps to read Classroom; ask the IT office, or paste announcements instead.",
        );
      }
      if (!res.ok) throw new GoogleProblem(`Google Classroom answered with an error (${res.status}). Try again later.`);
      for (const raw of (body?.[key] as unknown[]) ?? []) {
        const parsed = schema.safeParse(raw);
        if (parsed.success) items.push(parsed.data);
      }
      pageToken = typeof body?.nextPageToken === "string" ? body.nextPageToken : "";
      if (!pageToken || params.pageSize !== "100") break; // only course lists are paged through
    }
    return items;
  }

  return {
    async exchangeCode(code, codeVerifier) {
      const t = await token({ grant_type: "authorization_code", code, code_verifier: codeVerifier, redirect_uri: cfg.redirectUri });
      if (!t.refresh_token) throw new GoogleProblem("Google didn't give CoursePilot lasting access. Try connecting again.");
      return { refreshToken: t.refresh_token, scopes: t.scope.split(" ").filter(Boolean), email: emailFromIdToken(t.id_token) };
    },
    async accessToken(refreshToken) {
      return (await token({ grant_type: "refresh_token", refresh_token: refreshToken })).access_token;
    },
    listCourses: (accessToken) => get(accessToken, "/courses", { studentId: "me", courseStates: "ACTIVE", pageSize: "100" }, ClassroomCourseSchema, "courses"),
    listAnnouncements: (accessToken, courseId) =>
      get(accessToken, `/courses/${encodeURIComponent(courseId)}/announcements`, { pageSize: "20", orderBy: "updateTime desc" }, ClassroomAnnouncementSchema, "announcements"),
    listCourseWork: (accessToken, courseId) =>
      get(accessToken, `/courses/${encodeURIComponent(courseId)}/courseWork`, { pageSize: "30", orderBy: "updateTime desc" }, ClassroomCourseWorkSchema, "courseWork"),
    async revoke(refreshToken) {
      // Best effort: the connection is deleted on our side either way.
      await call(cfg.revokeUrl, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ token: refreshToken }),
      }).catch(() => undefined);
    },
  };
}
