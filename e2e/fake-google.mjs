// A stand-in for Google's consent screen, token endpoint and Classroom API,
// used only by e2e/google-classroom.spec.ts. Started by playwright.config.ts
// when GOOGLE_API_BASE_FOR_TESTS is set. Usage: node e2e/fake-google.mjs <port>
import { createServer } from "node:http";

const port = Number(process.argv[2] ?? 3199);
const scopes = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/classroom.courses.readonly",
  "https://www.googleapis.com/auth/classroom.announcements.readonly",
  "https://www.googleapis.com/auth/classroom.coursework.me.readonly",
].join(" ");
const idToken = ["e30", Buffer.from(JSON.stringify({ email: "e2e.student@example.edu" })).toString("base64url"), "sig"].join(".");

createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://127.0.0.1:${port}`);
  const json = (body) => res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(body));
  const due = new Date(Date.now() + 20 * 86_400_000);
  if (url.pathname === "/") {
    res.writeHead(200).end("fake google");
  } else if (url.pathname === "/o/oauth2/v2/auth") {
    // The "consent screen": approve straight away and send the browser back.
    const back = new URL(url.searchParams.get("redirect_uri"));
    back.searchParams.set("code", "fake-code");
    back.searchParams.set("state", url.searchParams.get("state"));
    res.writeHead(302, { location: back.toString() }).end();
  } else if (url.pathname === "/token") {
    json({ access_token: "fake-access", refresh_token: "fake-refresh", scope: scopes, id_token: idToken, expires_in: 3600 });
  } else if (url.pathname === "/revoke") {
    json({});
  } else if (url.pathname === "/v1/courses") {
    json({ courses: [{ id: "c1", name: "CS401 Distributed Systems", section: "A", courseState: "ACTIVE" }] });
  } else if (url.pathname === "/v1/courses/c1/announcements") {
    json({ announcements: [{ id: "a1", text: "No lab session this Thursday.", creationTime: new Date().toISOString(), alternateLink: "https://classroom.google.com/c/c1/p/a1" }] });
  } else if (url.pathname === "/v1/courses/c1/courseWork") {
    json({
      courseWork: [
        {
          id: "w1",
          title: "Lab report 6",
          workType: "ASSIGNMENT",
          creationTime: new Date().toISOString(),
          dueDate: { year: due.getUTCFullYear(), month: due.getUTCMonth() + 1, day: due.getUTCDate() },
          dueTime: { hours: 12 },
        },
      ],
    });
  } else {
    res.writeHead(404).end();
  }
}).listen(port, "127.0.0.1");
