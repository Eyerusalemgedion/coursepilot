// A small reader for iCalendar (.ics) files, enough for calendar export links
// such as Moodle's: VEVENTs with UID, SUMMARY, DESCRIPTION, CATEGORIES, URL and
// DTSTART. Recurring events (RRULE) are read as their first occurrence only;
// Moodle deadlines are single events. Pure functions, tested in ical.test.ts.
import { parseDateOnly, zonedDateTimeToUtc } from "./dates";

export type ICalStart = { allDay: true; date: string } | { allDay: false; at: Date };

export type ICalEvent = {
  uid: string;
  summary: string;
  description: string;
  categories: string[];
  url: string | null;
  start: ICalStart;
};

const MAX_EVENTS = 2000;

/** Lines folded onto the next line (starting with a space or tab) are joined back. */
function unfold(text: string): string[] {
  return text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").replace(/\n[ \t]/g, "").split("\n");
}

type Property = { name: string; params: Record<string, string>; value: string };

function parseLine(line: string): Property | null {
  // The value starts at the first ":" that is not inside a quoted parameter.
  let quoted = false;
  let colon = -1;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') quoted = !quoted;
    else if (line[i] === ":" && !quoted) {
      colon = i;
      break;
    }
  }
  if (colon < 1) return null;
  const [name, ...rawParams] = line.slice(0, colon).split(";");
  const params: Record<string, string> = {};
  for (const p of rawParams) {
    const eq = p.indexOf("=");
    if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, "");
  }
  return { name: name.toUpperCase(), params, value: line.slice(colon + 1) };
}

/** TEXT values escape newlines, commas, semicolons and backslashes. */
export function unescapeText(value: string): string {
  return value.replace(/\\([nN,;\\])/g, (_, c: string) => (c === "n" || c === "N" ? "\n" : c));
}

function splitList(value: string): string[] {
  return value
    .split(/(?<!\\),/)
    .map((v) => unescapeText(v).trim())
    .filter(Boolean);
}

const VALUE_DATE = /^(\d{4})(\d{2})(\d{2})$/;
const VALUE_DATE_TIME = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/;

function validTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/**
 * DTSTART as an all-day date or an instant. Times without a zone ("floating")
 * and times in a zone name this server doesn't know are read in `fallbackZone`.
 */
export function parseStart(prop: Property, fallbackZone: string): ICalStart | null {
  const value = prop.value.trim();
  const d = VALUE_DATE.exec(value);
  if (d || prop.params.VALUE === "DATE") {
    if (!d) return null;
    const iso = `${d[1]}-${d[2]}-${d[3]}`;
    return parseDateOnly(iso) ? { allDay: true, date: iso } : null;
  }
  const m = VALUE_DATE_TIME.exec(value);
  if (!m) return null;
  const [, y, mo, day, h, mi, s, z] = m;
  if (z) {
    const at = new Date(Date.UTC(+y, +mo - 1, +day, +h, +mi, +s));
    return Number.isNaN(at.getTime()) || at.getUTCDate() !== +day ? null : { allDay: false, at };
  }
  const zone = prop.params.TZID && validTimeZone(prop.params.TZID) ? prop.params.TZID : fallbackZone;
  const at = zonedDateTimeToUtc(`${y}-${mo}-${day}T${h}:${mi}`, zone);
  return at ? { allDay: false, at } : null;
}

/** Throws if the text is not a calendar at all; skips events it can't read. */
export function parseICalendar(text: string, fallbackZone: string): ICalEvent[] {
  if (!/^\s*BEGIN:VCALENDAR/i.test(text)) throw new Error("not-a-calendar");
  const events: ICalEvent[] = [];
  let current: Property[] | null = null;
  let depth = 0; // nested components inside a VEVENT, such as VALARM
  for (const line of unfold(text)) {
    const prop = parseLine(line);
    if (!prop) continue;
    const value = prop.value.trim().toUpperCase();
    if (prop.name === "BEGIN" && value === "VEVENT" && !current) {
      current = [];
      depth = 0;
    } else if (current && prop.name === "BEGIN") {
      depth++;
    } else if (current && prop.name === "END" && value !== "VEVENT") {
      depth--;
    } else if (current && prop.name === "END") {
      const event = toEvent(current, fallbackZone);
      if (event) events.push(event);
      current = null;
      if (events.length >= MAX_EVENTS) break;
    } else if (current && depth === 0) {
      current.push(prop);
    }
  }
  return events;
}

function toEvent(props: Property[], fallbackZone: string): ICalEvent | null {
  const get = (name: string) => props.find((p) => p.name === name);
  const uid = get("UID")?.value.trim();
  const dtstart = get("DTSTART");
  if (!uid || !dtstart) return null;
  const start = parseStart(dtstart, fallbackZone);
  if (!start) return null;
  const url = get("URL")?.value.trim() ?? null;
  return {
    uid,
    summary: unescapeText(get("SUMMARY")?.value ?? "").trim(),
    description: unescapeText(get("DESCRIPTION")?.value ?? "").trim(),
    categories: props.filter((p) => p.name === "CATEGORIES").flatMap((p) => splitList(p.value)),
    url: url && /^https?:\/\//i.test(url) ? url : null,
    start,
  };
}
