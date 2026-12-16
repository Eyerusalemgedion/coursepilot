// The signed-in app's main sections. `status` keeps the UI honest about what
// is built: planned sections are labelled "Coming soon" in the menu and on the
// landing page, never shown with sample data. (Since H1 no section is planned,
// so the old placeholder route was removed; unknown addresses get the 404 page.)
export type Section = {
  slug: string;
  label: string;
  href: string;
  status: "available" | "planned";
  phase?: number;
  summary: string;
};

export const SECTIONS: Section[] = [
  { slug: "dashboard", label: "Dashboard", href: "/dashboard", status: "available", summary: "Your academic and personal learning at a glance." },
  { slug: "academic", label: "Academic", href: "/academic", status: "available", phase: 2, summary: "Terms, courses, assignments and deadlines." },
  { slug: "tasks", label: "Tasks & Calendar", href: "/tasks", status: "available", phase: 2, summary: "Tasks, study sessions, deadlines and a calendar view." },
  { slug: "reminders", label: "Reminders", href: "/reminders", status: "available", phase: 2, summary: "In-app reminders for deadlines, exams and tasks." },
  { slug: "inbox", label: "Inbox", href: "/inbox", status: "available", phase: 2, summary: "Announcements from your courses and university, sorted by what concerns you." },
  { slug: "fees", label: "Fees", href: "/fees", status: "available", phase: 2, summary: "Your own record of tuition and other fees, payments and what is left to pay." },
  { slug: "learn", label: "Learning Spaces", href: "/learn", status: "available", phase: 3, summary: "Independent learning areas with goals and topics." },
  { slug: "library", label: "Library", href: "/library", status: "available", phase: 3, summary: "Save files, links, videos, books and notes in one place." },
  // "History" (timeline, topics, questions, search) lives inside the Journal (LEARNING_HISTORY.md §7).
  { slug: "journal", label: "Journal", href: "/journal", status: "available", phase: 4, summary: "Record what you studied, practiced and what confused you, and look back on it." },
  // One place for everything proposed to the student, by the Inbox rules or by AI (A3, ADR-044).
  { slug: "suggestions", label: "Suggestions", href: "/suggestions", status: "available", phase: 5, summary: "Changes CoursePilot proposes, from your Inbox and from AI, for you to accept, change or dismiss." },
  // "Ask my history" (A5, ADR-046): answers from the student's own records, with sources. Uses AI, which is off until the student turns it on.
  { slug: "assistant", label: "Assistant", href: "/assistant", status: "available", phase: 5, summary: "Ask questions about your own notes and journal, answered by AI from your records with links to the sources. Off until you turn AI on." },
  { slug: "settings", label: "Settings", href: "/settings", status: "available", summary: "Profile and preferences." },
];


// Sections described to visitors on the landing page. Built from SECTIONS so
// the landing page can never call a planned feature available.
export const PUBLIC_FEATURES = SECTIONS.filter((s) => s.slug !== "dashboard" && s.slug !== "settings");
