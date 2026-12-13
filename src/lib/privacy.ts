// What CoursePilot stores and why, in plain words. One list, shown on the
// landing page (short) and on /privacy (full), so the two can't disagree.
// Keep it true to prisma/schema.prisma: a PR that stores something new about
// the student adds or updates an entry here (ONB-1, ADR-028).

export type DataEntry = {
  what: string;
  why: string;
  // Extra detail shown only on /privacy.
  detail: string;
};

export const DATA_WE_COLLECT: DataEntry[] = [
  {
    what: "Your name, email address and password",
    why: "To create your account and sign you in.",
    detail:
      "The password is stored only as a one-way hash, so nobody can read it back. CoursePilot doesn't send marketing email.",
  },
  {
    what: "Sign-in sessions",
    why: "To keep you signed in and let you sign out.",
    detail:
      "Each session stores the browser's IP address and user agent as reported by your browser, so suspicious sign-ins can be spotted. Sessions expire, and signing out ends yours. One essential cookie holds your session; there are no advertising or tracking cookies.",
  },
  {
    what: "What you add",
    why: "To organize it for you. That is the whole point of the app.",
    detail:
      "Institutions, programs, terms, courses, assignments, exams and results, tasks, reminders, fees and payments you record, receipt files you attach (stored privately, never at a public link; photos are re-saved without their hidden details such as location), Learning Spaces with their goals and topics, Library entries and the files you upload to it (PDF, Word, images, text and Markdown up to 20 MB, stored privately) with the text CoursePilot reads from them without AI, announcements with how CoursePilot sorted them and your corrections, and your profile settings (display name, time zone, theme). Only you can see them.",
  },
  {
    what: "Sources you connect, if you choose to",
    why: "To collect announcements for your Inbox.",
    detail:
      "Telegram: your Telegram user ID and username, and the messages you forward to the bot, with their files (PDFs, Word files and photos up to 20 MB, stored privately) and the text CoursePilot reads from PDFs and Word files. Moodle or other calendar links: the link, stored encrypted. Google Classroom: your Google email and an access token, stored encrypted, with read-only permission. Disconnecting removes the stored credentials.",
  },
];

export const DATA_PROMISES = [
  "No ads, and your data is never sold.",
  "Nothing is shared with other students. Institutions you type stay yours and are never shown as officially verified.",
  "No AI service receives your data today. When the AI assistant arrives, it will send only what a request needs, and you'll be told before it does.",
] as const;
