import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { buttonStyles } from "@/components/ui/button-styles";
import { EmptyState } from "@/components/ui/empty-state";
import {
  addDays,
  addMonths,
  formatYearMonth,
  monthGrid,
  monthLabel,
  monthRange,
  parseWeek,
  parseYearMonth,
  weekDays,
  weekLabel,
  weekRange,
  type GridDay,
} from "@/lib/calendar";
import { toDateTimeLocalValue } from "@/lib/dates";
import { CalendarItemLink, TYPE_META } from "@/modules/calendar/calendar-item";
import { getCalendarItems, type CalendarItem } from "@/modules/calendar/service";
import { getProfile } from "@/modules/profile/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Calendar" };

// ?view=week&week=YYYY-MM-DD shows one week; otherwise ?month=YYYY-MM shows a month.

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const WEEKDAYS_LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export default async function CalendarPage({ searchParams }: PageProps<"/tasks/calendar">) {
  const user = await requireUser();
  const profile = await getProfile(user.id);
  const tz = profile.timezone;
  const now = new Date();
  const query = await searchParams;
  const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  const isWeek = str(query.view) === "week";

  // Month and week views share the grid below; only the range and labels differ.
  let weeks: GridDay[][];
  let label: string;
  let range: { from: Date; to: Date };
  let prev: { href: string; label: string };
  let next: { href: string; label: string };
  let monthHref: string;
  let weekHref: string;
  if (isWeek) {
    const monday = parseWeek(str(query.week), now, tz);
    weeks = [weekDays(monday).map((date) => ({ date, day: Number(date.slice(8, 10)), inMonth: true }))];
    label = weekLabel(monday);
    range = weekRange(monday, tz);
    prev = { href: `/tasks/calendar?view=week&week=${addDays(monday, -7)}`, label: `Previous week, ${weekLabel(addDays(monday, -7))}` };
    next = { href: `/tasks/calendar?view=week&week=${addDays(monday, 7)}`, label: `Next week, ${weekLabel(addDays(monday, 7))}` };
    monthHref = `/tasks/calendar?month=${monday.slice(0, 7)}`;
    weekHref = `/tasks/calendar?view=week&week=${monday}`;
  } else {
    const ym = parseYearMonth(str(query.month), now, tz);
    weeks = monthGrid(ym);
    label = monthLabel(ym);
    range = monthRange(ym, tz);
    prev = { href: `/tasks/calendar?month=${formatYearMonth(addMonths(ym, -1))}`, label: `Previous month, ${monthLabel(addMonths(ym, -1))}` };
    next = { href: `/tasks/calendar?month=${formatYearMonth(addMonths(ym, 1))}`, label: `Next month, ${monthLabel(addMonths(ym, 1))}` };
    monthHref = `/tasks/calendar?month=${formatYearMonth(ym)}`;
    weekHref = `/tasks/calendar?view=week&week=${weeks[0].find((d) => d.inMonth)!.date}`;
  }
  const items = await getCalendarItems(user.id, range, tz);

  const byDay = new Map<string, CalendarItem[]>();
  for (const item of items) byDay.set(item.day, [...(byDay.get(item.day) ?? []), item]);
  const today = toDateTimeLocalValue(now, tz).slice(0, 10);
  const time = (item: CalendarItem) => (item.at ? toDateTimeLocalValue(item.at, tz).slice(11, 16) : null);
  const days = [...byDay.keys()].sort();

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs items={[{ label: "Tasks", href: "/tasks" }, { label: "Calendar" }]} />
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{label}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Assignments, exams, tasks and term dates. Times are in {tz.replaceAll("_", " ")}.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <nav aria-label="Calendar view" className="flex rounded-lg border border-border p-0.5">
              {[
                { href: monthHref, text: "Month", current: !isWeek },
                { href: weekHref, text: "Week", current: isWeek },
              ].map((v) => (
                <Link
                  key={v.text}
                  href={v.href}
                  aria-current={v.current ? "page" : undefined}
                  className={`rounded-md px-3 py-1.5 text-sm ${v.current ? "bg-accent font-medium text-accent-foreground" : "text-muted-foreground hover:text-foreground"}`}
                >
                  {v.text}
                </Link>
              ))}
            </nav>
            <nav aria-label={isWeek ? "Week" : "Month"} className="flex gap-2">
              <Link href={prev.href} className={buttonStyles.secondary} aria-label={prev.label}>
                <ChevronLeft className="size-4" />
                Previous
              </Link>
              <Link href={isWeek ? "/tasks/calendar?view=week" : "/tasks/calendar"} className={buttonStyles.secondary}>
                Today
              </Link>
              <Link href={next.href} className={buttonStyles.secondary} aria-label={next.label}>
                Next
                <ChevronRight className="size-4" />
              </Link>
            </nav>
          </div>
        </header>
      </div>

      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Legend">
        {Object.values(TYPE_META).map(({ icon: Icon, label: l }) => (
          <li key={l} className="flex items-center gap-1">
            <Icon className="size-3.5 text-primary" />
            {l}
          </li>
        ))}
      </ul>

      {/* Month grid for wider screens. */}
      <table className="hidden w-full table-fixed border-collapse overflow-hidden rounded-xl border border-border bg-surface text-sm md:table">
        <caption className="sr-only">{label}</caption>
        <thead>
          <tr>
            {WEEKDAYS.map((d, i) => (
              <th key={d} scope="col" className="border-b border-border px-2 py-2 text-left text-xs font-medium text-muted-foreground">
                <abbr title={WEEKDAYS_LONG[i]} className="no-underline">{d}</abbr>
                {isWeek && <span className="ml-1">{weeks[0][i].day}</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week[0].date}>
              {week.map((day) => {
                const dayItems = byDay.get(day.date) ?? [];
                const isToday = day.date === today;
                return (
                  <td
                    key={day.date}
                    aria-current={isToday ? "date" : undefined}
                    className={`${isWeek ? "h-72" : "h-28"} border border-border p-1 align-top ${day.inMonth ? "" : "bg-surface-muted/60 text-muted-foreground"}`}
                  >
                    {isWeek ? (
                      isToday && <span className="mb-1 block text-xs font-semibold text-primary">Today</span>
                    ) : (
                      <span className={`mb-1 inline-flex size-6 items-center justify-center rounded-full text-xs ${isToday ? "bg-primary font-semibold text-primary-foreground" : ""}`}>
                        {day.day}
                      </span>
                    )}
                    <div className="space-y-0.5">
                      {dayItems.map((item) => (
                        <CalendarItemLink key={item.key} item={item} time={time(item)} compact={!isWeek} />
                      ))}
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      {/* Agenda list: the whole view on phones. */}
      <section aria-labelledby="agenda-heading" className="md:hidden">
        <h2 id="agenda-heading" className="sr-only">Agenda for {label}</h2>
        {days.length === 0 ? (
          <EmptyState illustration="calendar" message={`Nothing scheduled this ${isWeek ? "week" : "month"}.`} />
        ) : (
          <ol className="space-y-4">
            {days.map((d) => (
              <li key={d}>
                <h3 className="mb-1 text-sm font-semibold">
                  {new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`))}
                  {d === today && <span className="ml-2 text-xs font-medium text-primary">Today</span>}
                </h3>
                <div className="space-y-1 rounded-lg border border-border bg-surface p-2">
                  {byDay.get(d)!.map((item) => (
                    <CalendarItemLink key={item.key} item={item} time={time(item)} />
                  ))}
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      {items.length === 0 && (
        <p className="hidden text-sm text-muted-foreground md:block">
          Nothing scheduled this {isWeek ? "week" : "month"}. Items appear here when you give assignments, exams or tasks a date.
        </p>
      )}
    </div>
  );
}
