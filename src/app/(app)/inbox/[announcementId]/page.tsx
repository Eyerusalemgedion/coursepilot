import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { Bookmark, BookmarkCheck, ExternalLink, LibraryBig, MailOpen, Paperclip, Trash2 } from "lucide-react";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { buttonStyles } from "@/components/ui/button-styles";
import { Badge, Card } from "@/components/ui/card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { inputStyles } from "@/components/ui/form";
import { formatDateOnly, formatDateTime, parseDateOnly } from "@/lib/dates";
import { getProfile } from "@/modules/profile/service";
import { listCourses } from "@/modules/courses/service";
import {
  deleteAnnouncementAction,
  linkCourseAction,
  setCategoryAction,
  setReadAction,
  setRelevanceAction,
  setSavedAction,
  unlinkCourseAction,
} from "@/modules/inbox/actions";
import { moveText, ReasonList, RELEVANCE_LABELS, sourceText, TRIGGER_LABELS } from "@/modules/inbox/parts";
import { CATEGORIES, CATEGORY_LABELS, type InboxCategory } from "@/modules/inbox/schema";
import { getAnnouncement, markReadOnOpen, type AttachmentInfo } from "@/modules/inbox/service";
import { saveSourceFileAction } from "@/modules/library/actions";
import { SuggestionForm } from "@/modules/inbox/suggestion-form";
import { requireUser } from "@/server/session";

const FILE_STATUS_TEXT = {
  PENDING: "Saving…",
  TOO_LARGE: "Not saved: larger than 20 MB",
  UNSUPPORTED: "Not saved: only PDFs, Word files and photos are kept",
  FAILED: "Couldn’t be saved",
} as const;

// Shown next to a saved file whose text wasn't read (O8c: no AI).
const TEXT_STATUS_TEXT = {
  PHOTO: "Reading text in photos needs AI, which isn’t set up yet",
  NOT_READ: "Text not read",
  NO_TEXT: "No text found, maybe a scan. Reading scans needs AI.",
  FAILED: "Couldn’t read the text",
  READ: "",
} as const;
export async function generateMetadata({ params }: PageProps<"/inbox/[announcementId]">): Promise<Metadata> {
  const user = await requireUser();
  const a = await getAnnouncement(user.id, (await params).announcementId);
  return { title: a ? a.title : "Not found" };
}

const FACT_LABELS = {
  COURSE_CODE: "Course code",
  AUDIENCE: "Addressed to",
  YEAR_OF_STUDY: "Year of study",
  DATE: "Date mentioned",
  CATEGORY: "Category guess",
  FACULTY: "Faculty or college",
  COHORT: "Batch or section",
  TERM: "Semester or term",
} as const;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function factValue(name: keyof typeof FACT_LABELS, value: string) {
  if (name === "DATE") {
    const date = parseDateOnly(value);
    if (date) return formatDateOnly(date);
    const noYear = /^--(\d{2})-(\d{2})$/.exec(value);
    if (noYear) return `${MONTHS[Number(noYear[1]) - 1]} ${Number(noYear[2])} (no year given)`;
    return `${value} (day/month order not certain)`;
  }
  if (name === "AUDIENCE" && value === "ALL") return "All students";
  if (name === "YEAR_OF_STUDY") return `Year ${value}`;
  if (name === "CATEGORY") return CATEGORY_LABELS[value as InboxCategory] ?? value;
  if (name === "COHORT" || name === "TERM") return keyText(value);
  return value;
}

const SEASONS: Record<string, string> = { FALL: "Fall", SPRING: "Spring", SUMMER: "Summer", WINTER: "Winter" };

// Batch and term keys from src/lib/inbox/extract.ts, in words.
function keyText(key: string) {
  const [kind, a, b] = key.split(":");
  if (kind === "YEAR") return `${a}${b === "EC" ? " E.C." : b === "GC" ? " G.C." : ""} batch`;
  if (kind === "BATCH") return `Batch ${a}`;
  if (kind === "SECTION") return `Section ${a}`;
  if (kind === "SEM") return `Semester ${a}`;
  if (kind === "SEASON") return `${SEASONS[a] ?? a} ${b}`;
  return key;
}

const SUGGESTION_LABELS = { ADD_ASSIGNMENT: "Add assignment", ADD_EXAM: "Add exam", ADD_TASK: "Add to-do" } as const;

// Where an accepted suggestion's record is listed.
const resultHref = (type: string | null) => (type === "task" ? "/tasks" : "/academic/deadlines");

function formatSize(bytes: number) {
  return bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`;
}

function Hidden({ id, returnTo }: { id: string; returnTo: string }) {
  return (
    <>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="returnTo" value={returnTo} />
    </>
  );
}

export default async function AnnouncementPage({ params }: PageProps<"/inbox/[announcementId]">) {
  const user = await requireUser();
  const { announcementId } = await params;
  const a = await getAnnouncement(user.id, announcementId);
  if (!a) notFound();
  // Opening an announcement counts as reading it (first time only).
  await markReadOnOpen(user.id, a.id);

  const [courses, { timezone }] = await Promise.all([listCourses(user.id), getProfile(user.id)]);
  const linkedIds = new Set(a.courses.map((c) => c.courseId));
  const linkable = courses.filter((c) => !linkedIds.has(c.id));
  const courseOptions = courses.map((c) => ({ id: c.id, label: c.code ? `${c.code} · ${c.title}` : c.title }));
  const self = `/inbox/${a.id}`;
  const original = a.messages[0];

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ label: "Inbox", href: "/inbox" }, { label: a.title }]} />

      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight break-words">{a.title}</h1>
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>{sourceText(original)}</span>
          <span aria-hidden="true">·</span>
          <span>{formatDateOnly(a.publishedAt)}</span>
          <Badge>{CATEGORY_LABELS[a.category]}</Badge>
          <Badge>{RELEVANCE_LABELS[a.relevance]}</Badge>
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          <form action={setSavedAction}>
            <Hidden id={a.id} returnTo={self} />
            <input type="hidden" name="on" value={a.savedAt ? "false" : "true"} />
            <button type="submit" className={buttonStyles.secondary}>
              {a.savedAt ? <BookmarkCheck className="size-4 text-primary" /> : <Bookmark className="size-4" />}
              {a.savedAt ? "Saved" : "Save"}
            </button>
          </form>
          <form action={setReadAction}>
            <Hidden id={a.id} returnTo="/inbox" />
            <input type="hidden" name="on" value="false" />
            <button type="submit" className={buttonStyles.ghost}>
              <MailOpen className="size-4" />
              Mark as unread
            </button>
          </form>
          {original?.originalUrl && (
            <a href={original.originalUrl} className={buttonStyles.ghost} rel="noopener noreferrer" target="_blank">
              <ExternalLink className="size-4" />
              Open the original<span className="sr-only"> (opens in a new tab)</span>
            </a>
          )}
        </div>
      </header>

      {a.suggestions.length > 0 && (
        <Card title="Suggested actions" description="Suggestions only. Nothing is added to your courses or tasks until you press Add, and you can change every field first.">
          <ul className="space-y-4">
            {a.suggestions.map((sg) => (
              <li key={sg.id} className="rounded-lg border border-border p-4">
                <p className="mb-3 text-sm font-medium">
                  {SUGGESTION_LABELS[sg.kind]}: {sg.payload.title} · {formatDateOnly(parseDateOnly(sg.payload.date)!)}
                </p>
                {sg.status === "ACCEPTED" ? (
                  <p className="text-sm text-muted-foreground">
                    Added.{" "}
                    <a href={resultHref(sg.resultType)} className="font-medium text-primary hover:underline">
                      See it
                    </a>
                  </p>
                ) : (
                  <SuggestionForm suggestion={{ id: sg.id, kind: sg.kind, payload: sg.payload }} courses={courseOptions} returnTo={self} />
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <div className="space-y-6">
          <Card title={a.messages.length > 1 ? `Original message (${a.messages.length} sources)` : "Original message"} description="Kept exactly as it was received. CoursePilot never changes it.">
            <div className="space-y-4">
              {a.messages.map((m) => {
                const files = (m.attachments as AttachmentInfo[] | null) ?? [];
                return (
                  <div key={m.id} className="space-y-2">
                    {a.messages.length > 1 && (
                      <p className="text-xs text-muted-foreground">
                        {sourceText(m)}
                        {m.originalUrl && (
                          <>
                            {" · "}
                            <a href={m.originalUrl} className="text-primary hover:underline" rel="noopener noreferrer" target="_blank">
                              original<span className="sr-only"> (opens in a new tab)</span>
                            </a>
                          </>
                        )}
                      </p>
                    )}
                    {m.text.trim() ? (
                      <div className="whitespace-pre-wrap break-words rounded-lg bg-surface-muted p-4 text-sm leading-relaxed">{m.text}</div>
                    ) : (
                      <p className="text-sm text-muted-foreground">No text, only a file.</p>
                    )}
                    {files.length > 0 && (
                      <div className="text-sm">
                        <ul className="space-y-1">
                          {files.map((f, i) => {
                            const saved = m.files.find((x) => x.position === i);
                            const name = saved?.file?.originalName ?? f.fileName ?? (f.kind === "photo" ? "Photo" : "File");
                            const size = saved?.file?.sizeBytes ?? f.sizeBytes;
                            const isImage = saved?.file?.mimeType.startsWith("image/");
                            return (
                              <li key={i} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <Paperclip className="size-4 text-muted-foreground" />
                                {saved?.status === "SAVED" && saved.file ? (
                                  <a
                                    href={`/api/files/${saved.file.id}`}
                                    className="font-medium text-primary underline-offset-2 hover:underline"
                                    {...(isImage ? { target: "_blank", rel: "noopener" } : { download: name })}
                                  >
                                    {name}
                                    <span className="sr-only">{isImage ? " (opens in a new tab)" : " (download)"}</span>
                                  </a>
                                ) : (
                                  <span>{name}</span>
                                )}
                                {size ? <span className="text-xs text-muted-foreground">{formatSize(size)}</span> : null}
                                {saved && saved.status !== "SAVED" && <span className="text-xs text-muted-foreground">{FILE_STATUS_TEXT[saved.status]}</span>}
                                {saved?.status === "SAVED" && saved.textStatus !== "READ" && (
                                  <span className="text-xs text-muted-foreground">{TEXT_STATUS_TEXT[isImage ? "PHOTO" : saved.textStatus]}</span>
                                )}
                                {saved?.status === "SAVED" && saved.file && (
                                  saved.libraryEntry ? (
                                    <Link href={`/library/${saved.libraryEntry.id}`} aria-label={`In your Library: ${name}`} className="text-xs font-medium text-primary hover:underline">
                                      In your Library
                                    </Link>
                                  ) : (
                                    <form action={saveSourceFileAction}>
                                      <input type="hidden" name="sourceFileId" value={saved.id} />
                                      <button type="submit" aria-label={`Save to Library: ${name}`} className="inline-flex min-h-6 items-center gap-1 rounded-md px-1.5 text-xs font-medium text-primary hover:bg-surface-muted">
                                        <LibraryBig className="size-3.5" />
                                        Save to Library
                                      </button>
                                    </form>
                                  )
                                )}
                                {saved?.textStatus === "READ" && saved.extractedText && (
                                  <details className="basis-full pl-6">
                                    <summary className="inline-flex min-h-6 cursor-pointer items-center text-xs font-medium text-primary">Text read from this file</summary>
                                    <div className="mt-1 max-h-80 overflow-y-auto whitespace-pre-wrap break-words rounded-lg bg-surface-muted p-3 text-xs leading-relaxed">{saved.extractedText}</div>
                                  </details>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                        {files.some((_, i) => m.files.find((x) => x.position === i)?.status !== "SAVED") && (
                          <p className="mt-1 text-xs text-muted-foreground">
                            {m.files.length === 0 ? "This file wasn’t saved in CoursePilot" : "Some files aren’t saved in CoursePilot"}
                            {m.originalUrl ? ", so open the original to get them." : "."}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>

          <Card title="What CoursePilot found" description="Found by simple text rules. “Stated” means the words are in the message or its files; “Guess” means it was inferred.">
            {a.facts.length === 0 ? (
              <p className="text-sm text-muted-foreground">No course codes, audience, year or dates were found in the text.</p>
            ) : (
              <dl className="divide-y divide-border text-sm">
                {a.facts.map((f) => (
                  <div key={f.id} className="grid gap-1 py-2 sm:grid-cols-[10rem_1fr]">
                    <dt className="text-muted-foreground">{FACT_LABELS[f.name]}</dt>
                    <dd className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{factValue(f.name, f.value)}</span>
                      <Badge>{f.provenance === "STATED" ? "Stated" : f.provenance === "USER" ? "You" : "Guess"}</Badge>
                      {f.evidence && <span className="text-muted-foreground">from “{f.evidence}”</span>}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Why it's here">
            <div className="space-y-4">
              {a.relevanceSetBy === "USER" && (
                <p className="text-sm font-medium">You marked this as {RELEVANCE_LABELS[a.relevance].toLowerCase()}.</p>
              )}
              <div className="space-y-2">
                {a.relevanceSetBy === "USER" && <p className="text-xs text-muted-foreground">CoursePilot&rsquo;s reasons:</p>}
                <ReasonList reasons={a.relevanceReasons} />
              </div>
              <div className="flex flex-wrap gap-2">
                {a.relevance !== "RELEVANT" && (
                  <form action={setRelevanceAction}>
                    <Hidden id={a.id} returnTo={self} />
                    <input type="hidden" name="relevance" value="RELEVANT" />
                    <button type="submit" className={buttonStyles.secondary}>This is for me</button>
                  </form>
                )}
                {a.relevance !== "NOT_RELEVANT" && (
                  <form action={setRelevanceAction}>
                    <Hidden id={a.id} returnTo={self} />
                    <input type="hidden" name="relevance" value="NOT_RELEVANT" />
                    <button type="submit" className={buttonStyles.secondary}>Not for me</button>
                  </form>
                )}
              </div>
            </div>
          </Card>

          {a.relevanceChanges.length > 0 && (
            <Card title="Sorting history" description="When you change your courses or studies, CoursePilot checks this announcement again. Your read and saved marks stay as they were.">
              <ol className="space-y-4 text-sm">
                {a.relevanceChanges.map((c) => (
                  <li key={c.id} className="space-y-1">
                    <p className="font-medium">{moveText(c.fromRelevance, c.toRelevance)}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatDateTime(c.createdAt, timezone)}, after {TRIGGER_LABELS[c.trigger]}
                    </p>
                    <ReasonList reasons={c.reasons} />
                  </li>
                ))}
              </ol>
            </Card>
          )}

          <Card title="Courses">
            <div className="space-y-3">
              {a.courses.length === 0 ? (
                <p className="text-sm text-muted-foreground">Not linked to any of your courses.</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {a.courses.map((c) => (
                    <li key={c.id} className="flex items-start justify-between gap-2">
                      <span>
                        <span className="font-medium">{c.course.code ? `${c.course.code} · ` : ""}{c.course.title}</span>
                        <span className="block text-xs text-muted-foreground">{c.reason}</span>
                      </span>
                      <form action={unlinkCourseAction}>
                        <Hidden id={a.id} returnTo={self} />
                        <input type="hidden" name="courseId" value={c.courseId} />
                        <button type="submit" className={`${buttonStyles.ghost} px-2`} aria-label={`Unlink course: ${c.course.title}`}>
                          <Trash2 className="size-4" />
                        </button>
                      </form>
                    </li>
                  ))}
                </ul>
              )}
              {linkable.length > 0 && (
                <form action={linkCourseAction} className="flex items-end gap-2">
                  <Hidden id={a.id} returnTo={self} />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <label htmlFor="link-course" className="block text-sm font-medium">Link a course</label>
                    <select id="link-course" name="courseId" className={inputStyles} defaultValue={linkable[0].id}>
                      {linkable.map((c) => (
                        <option key={c.id} value={c.id}>{c.code ? `${c.code} · ${c.title}` : c.title}</option>
                      ))}
                    </select>
                  </div>
                  <button type="submit" className={buttonStyles.secondary}>Link</button>
                </form>
              )}
            </div>
          </Card>

          <Card title="Category" description={a.categorySetBy === "USER" ? "Set by you." : "A guess from keywords. Change it if it's wrong."}>
            <form action={setCategoryAction} className="flex items-end gap-2">
              <Hidden id={a.id} returnTo={self} />
              <div className="min-w-0 flex-1 space-y-1.5">
                <label htmlFor="category" className="block text-sm font-medium">Category</label>
                <select id="category" name="category" className={inputStyles} defaultValue={a.category}>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>
                  ))}
                </select>
              </div>
              <button type="submit" className={buttonStyles.secondary}>Save category</button>
            </form>
          </Card>

          <ConfirmSubmit
            action={deleteAnnouncementAction}
            fields={{ id: a.id }}
            confirmMessage="Delete this announcement from your inbox? The original text you pasted will be deleted too."
            className={`${buttonStyles.ghost} hover:text-danger`}
          >
            <Trash2 className="size-4" />
            Delete from inbox
          </ConfirmSubmit>
        </div>
      </div>
    </div>
  );
}
