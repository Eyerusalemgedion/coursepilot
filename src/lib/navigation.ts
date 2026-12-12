// The signed-in app's main sections. `status` keeps the UI honest about what
// is built: planned sections render a "Coming soon" page, never sample data.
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
  { slug: "journal", label: "Journal", href: "/journal", status: "planned", phase: 4, summary: "Record what you studied, practiced and what confused you." },
  { slug: "history", label: "History", href: "/history", status: "planned", phase: 4, summary: "Timeline and topic-based views of everything you have learned." },
  { slug: "settings", label: "Settings", href: "/settings", status: "available", summary: "Profile and preferences." },
];

export const PLANNED_SECTIONS = SECTIONS.filter((s) => s.status === "planned");

export function findPlannedSection(slug: string): Section | undefined {
  return PLANNED_SECTIONS.find((s) => s.slug === slug);
}

// Sections described to visitors on the landing page. Built from SECTIONS so
// the landing page can never call a planned feature available.
export const PUBLIC_FEATURES = SECTIONS.filter((s) => s.slug !== "dashboard" && s.slug !== "settings");
