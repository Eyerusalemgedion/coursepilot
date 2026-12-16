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
  {
    what: "AI use, if you turn AI on",
    why: "To keep AI within its daily and monthly limits and show you what it cost.",
    detail:
      "For each AI request: when, which feature, which provider and model answered, how many tokens it used, its estimated cost, and whether it worked. Not the text that was sent or the answer. Also the date you turned AI on, the AI provider you picked and the one whose terms you accepted, and the AI summaries you ask for, kept with their Library entry, labelled AI, and deleted with it or whenever you choose. AI suggestions (topics, links) are kept with what you decided, as a record you can see on the Suggestions page. Assistant conversations (your questions and its answers, with links to the records they cite) are kept until you delete them.",
  },
];

export const DATA_PROMISES = [
  "No ads, and your data is never sold.",
  "Nothing is shared with other students. Institutions you type stay yours and are never shown as officially verified.",
  "AI is off until you turn it on in Settings. While it is off, nothing of yours is sent to an AI service.",
] as const;

// What happens when a student turns AI on (ADR-042, ADR-048). Shown next to
// the switch in Settings and on /privacy, so the two always say the same
// thing. The common points hold for every provider; each provider adds what
// its own terms say. Keep it true to src/modules/ai, docs/AI_FOUNDATION.md §4
// and the providers' current terms (checked 2026-12-16).
export const AI_COMMON_POINTS = [
  "Off by default. Nothing is sent until you turn AI on, and you can turn it off at any time.",
  "Only when you press an AI button, and only what that request needs: the one Library item you ask it to summarize; for topic suggestions, the text of the notes and read files linked to that space or course plus its topic names; to match one Library item to your topics, that item's text plus your topic names and where they are. For a question to the Assistant: your question, your last few questions and answers in that conversation, and the records its searches find (entries, notes, read files and topic names, as much as the answer needs). Never your email, password, fees, receipts or connected-account tokens.",
  "Anything the AI writes is labelled AI. It suggests, and you decide. It changes nothing by itself, except adding links between your own items if you choose “Auto for low-risk”, each with Undo.",
  "CoursePilot keeps a log of each AI request (which feature, which provider and model, tokens used and estimated cost), but not what was sent. You can see it under Your AI use. What you keep (summaries, Assistant conversations) you can delete.",
  "There is a daily limit per student and a monthly spending limit for the whole app.",
] as const;

export type AIProviderDisclosure = { provider: string; points: readonly string[]; links: readonly { label: string; href: string }[] };

export const AI_PROVIDER_DISCLOSURES: Record<"anthropic" | "gemini", AIProviderDisclosure> = {
  anthropic: {
    provider: "Anthropic (Claude)",
    points: [
      "It goes to Anthropic, the company that makes the Claude models. Under Anthropic's commercial terms, what CoursePilot sends is not used to train their models, and is deleted from their systems within 30 days (longer only where the law requires or for misuse checks).",
    ],
    links: [
      { label: "Anthropic: is my data used for model training?", href: "https://privacy.claude.com/en/articles/7996868-is-my-data-used-for-model-training" },
      { label: "Anthropic: how long is API data kept?", href: "https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data" },
    ],
  },
  // From Google's Gemini API Additional Terms (last updated 2026-04-28). No
  // promise here goes beyond what those terms say.
  gemini: {
    provider: "Google (Gemini)",
    points: [
      "It goes to Google, through the Gemini API.",
      "On Google's free tier, Google may use what CoursePilot sends and what Gemini answers to improve its products and machine-learning technologies, which can include training, and human reviewers may read and annotate it (Google says it first disconnects it from the account and key). Google's terms say not to send sensitive, confidential or personal information on the free tier. Use Gemini only with made-up test content unless this server uses a paid key.",
      "With a paid Gemini key, Google says it doesn't use prompts or answers to improve its products, but keeps them for a limited time to detect misuse. Google doesn't say how long.",
      "CoursePilot can't tell whether this server's Gemini key is free or paid. Ask whoever runs your CoursePilot; if you don't know, assume the free tier.",
      "Google's terms require you to be 18 or older to use Gemini this way.",
    ],
    links: [{ label: "Google: Gemini API Additional Terms of Service", href: "https://ai.google.dev/gemini-api/terms" }],
  },
};
