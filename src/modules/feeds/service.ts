import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { parseICalendar, type ICalEvent } from "@/lib/ical";
import { ingestMessage } from "@/modules/inbox/service";
import { getProfile } from "@/modules/profile/service";
import { db } from "@/server/db";
import { decryptSecret, encryptSecret, hashSecret } from "@/server/secrets";
import { FetchProblem, fetchCalendarText } from "./fetch";
import { describeFeedUrl } from "./schema";

// Calendar links (ADR-026), mainly Moodle's calendar export. Each upcoming
// event becomes one inbox item through the same ingestMessage path as pasted
// and Telegram messages, so matching and suggestions work the same way.
// Ownership: every query filters by userId; the link itself is encrypted.

export type FetchText = (url: string) => Promise<string>;

/** Events further ahead than this are left for a later sync. */
const LOOKAHEAD_DAYS = 365;
/** Feeds are re-read in the background when older than this (see syncStaleFeeds). */
export const STALE_AFTER_MS = 6 * 60 * 60 * 1000;

const feedSelect = {
  id: true,
  label: true,
  isMoodle: true,
  lastSyncAt: true,
  lastSuccessAt: true,
  lastError: true,
  lastAddedCount: true,
  createdAt: true,
} as const;

export type FeedSummary = Prisma.CalendarFeedGetPayload<{ select: typeof feedSelect }>;

export function listFeeds(userId: string): Promise<FeedSummary[]> {
  return db.calendarFeed.findMany({ where: { userId }, select: feedSelect, orderBy: { createdAt: "asc" } });
}

export type AddFeedResult =
  | { ok: true; data: { id: string; label: string; added: number; upcoming: number } }
  | { ok: false; error: string };

/**
 * Checks that the link really returns a calendar before saving it, so a
 * wrong link is reported straight away instead of failing quietly later.
 */
export async function addFeed(userId: string, url: string, fetchText: FetchText = fetchCalendarText): Promise<AddFeedResult> {
  const urlHash = hashSecret(url);
  const existing = await db.calendarFeed.findUnique({ where: { userId_urlHash: { userId, urlHash } }, select: { id: true } });
  if (existing) return { ok: false, error: "You already added this calendar link." };

  const read = await readFeed(userId, url, fetchText);
  if (!read.ok) return read;

  const { label, isMoodle } = describeFeedUrl(url);
  let feed;
  try {
    feed = await db.calendarFeed.create({
      data: { userId, label, isMoodle, urlEncrypted: encryptSecret(url), urlHash, lastSyncAt: new Date(), lastSuccessAt: new Date() },
      select: { id: true },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { ok: false, error: "You already added this calendar link." };
    }
    throw error;
  }
  const { added, upcoming } = await ingestEvents(userId, feed.id, label, isMoodle, read.events, read.timeZone);
  await db.calendarFeed.updateMany({ where: { id: feed.id, userId }, data: { lastAddedCount: added } });
  return { ok: true, data: { id: feed.id, label, added, upcoming } };
}

export async function removeFeed(userId: string, feedId: string): Promise<boolean> {
  // Inbox items already created stay: they are the student's now.
  const { count } = await db.calendarFeed.deleteMany({ where: { id: feedId, userId } });
  return count === 1;
}

export type SyncResult = { ok: true; data: { added: number; upcoming: number } } | { ok: false; error: string };

export async function syncFeed(userId: string, feedId: string, fetchText: FetchText = fetchCalendarText): Promise<SyncResult> {
  const feed = await db.calendarFeed.findFirst({ where: { id: feedId, userId } });
  if (!feed) return { ok: false, error: "That calendar link doesn't exist." };

  const url = decryptSecret(feed.urlEncrypted);
  const read = url
    ? await readFeed(userId, url, fetchText)
    : { ok: false as const, error: "CoursePilot can no longer read this saved link (the server's key changed). Remove it and add it again." };
  if (!read.ok) {
    await db.calendarFeed.updateMany({ where: { id: feed.id, userId }, data: { lastSyncAt: new Date(), lastError: read.error } });
    return read;
  }
  const { added, upcoming } = await ingestEvents(userId, feed.id, feed.label, feed.isMoodle, read.events, read.timeZone);
  await db.calendarFeed.updateMany({
    where: { id: feed.id, userId },
    data: { lastSyncAt: new Date(), lastSuccessAt: new Date(), lastError: null, lastAddedCount: added },
  });
  return { ok: true, data: { added, upcoming } };
}

/**
 * Re-reads this student's feeds that haven't been read for STALE_AFTER_MS.
 * Called after the Inbox page is sent (Next's `after`), so opening the Inbox
 * keeps Moodle deadlines fresh without a background job runner (ADR-026).
 * Never throws: failures are saved on the feed and shown in Settings.
 */
export async function syncStaleFeeds(userId: string, now = new Date(), fetchText: FetchText = fetchCalendarText) {
  const stale = await db.calendarFeed.findMany({
    where: { userId, OR: [{ lastSyncAt: null }, { lastSyncAt: { lt: new Date(now.getTime() - STALE_AFTER_MS) } }] },
    select: { id: true },
  });
  for (const feed of stale) {
    try {
      await syncFeed(userId, feed.id, fetchText);
    } catch (error) {
      console.error("Calendar sync failed", error);
    }
  }
  return stale.length;
}

type Read = { ok: true; events: ICalEvent[]; timeZone: string } | { ok: false; error: string };

async function readFeed(userId: string, url: string, fetchText: FetchText): Promise<Read> {
  const { timezone } = await getProfile(userId);
  let text: string;
  try {
    text = await fetchText(url);
  } catch (error) {
    if (error instanceof FetchProblem) return { ok: false, error: error.reason };
    console.error("Calendar fetch failed", error);
    return { ok: false, error: "Couldn't download the calendar. Try again later." };
  }
  try {
    return { ok: true, events: parseICalendar(text, timezone), timeZone: timezone };
  } catch {
    return { ok: false, error: "That link didn't return a calendar. In Moodle, copy the link from Calendar → Export calendar → Get calendar URL." };
  }
}

/** "15 December 2026, 23:59" in the student's time zone: a form the inbox rules read as a stated date and time. */
function describeStart(event: ICalEvent, timeZone: string): string {
  if (event.start.allDay) {
    const [y, m, d] = event.start.date.split("-").map(Number);
    return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
  }
  const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone }).format(event.start.at);
  const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone }).format(event.start.at);
  return `${date}, ${time}`;
}

/** The text stored as the original message: exactly what the calendar says, in a readable form. */
export function eventText(event: ICalEvent, timeZone: string): string {
  const lines = [event.summary || "Calendar event"];
  if (event.categories.length) lines.push(`Course: ${event.categories.join(", ")}`);
  lines.push(`Date: ${describeStart(event, timeZone)}`);
  if (event.description) lines.push("", event.description);
  return lines.join("\n");
}

function localDay(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone }).format(at);
}

async function ingestEvents(userId: string, feedId: string, label: string, isMoodle: boolean, events: ICalEvent[], timeZone: string) {
  const now = new Date();
  const today = localDay(now, timeZone);
  const until = localDay(new Date(now.getTime() + LOOKAHEAD_DAYS * 86_400_000), timeZone);
  const upcoming = events.filter((e) => {
    const day = e.start.allDay ? e.start.date : localDay(e.start.at, timeZone);
    return day >= today && day <= until;
  });
  let added = 0;
  for (const event of upcoming) {
    try {
      const result = await ingestMessage(userId, {
        kind: "CALENDAR_FEED",
        // The start time is part of the ID, so when Moodle moves a deadline the
        // new date arrives as a new inbox item instead of being skipped.
        externalId: `${feedId}:${event.uid}:${event.start.allDay ? event.start.date : event.start.at.toISOString()}`.slice(0, 500),
        sourceLabel: `${isMoodle ? "Moodle calendar" : "Calendar"} (${label})`,
        originalUrl: event.url,
        text: eventText(event, timeZone),
        postedAt: null,
      });
      if (result.status === "added") added++;
    } catch (error) {
      // Two syncs at the same moment can race on the same event; the other one stored it.
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) throw error;
    }
  }
  return { added, upcoming: upcoming.length };
}
