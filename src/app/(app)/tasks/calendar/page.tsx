import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { buttonStyles } from "@/components/ui/button-styles";
import { EmptyState } from "@/components/ui/empty-state";
import { addMonths, formatYearMonth, monthGrid, monthLabel, monthRange, parseYearMonth } from "@/lib/calendar";
import { toDateTimeLocalValue } from "@/lib/dates";
import { CalendarItemLink, TYPE_META } from "@/modules/calendar/calendar-item";
import { getCalendarItems, type CalendarItem } from "@/modules/calendar/service";
import { getProfile } from "@/modules/profile/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Calendar" };

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const WEEKDAYS_LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export default async function CalendarPage({ searchParams }: PageProps<"/tasks/calendar">) {
  const user = await requireUser();
  const profile = await getProfile(user.id);
  const tz = profile.timezone;
  const now = new Date();
  const monthParam = (await searchParams).month;
  const ym = parseYearMonth(typeof monthParam === "string" ? monthParam : undefined, now, tz);
  const items = await getCalendarItems(user.id, monthRange(ym, tz), tz);

  const byDay = new Map<string, CalendarItem[]>();
  for (const item of items) byDay.set(item.day, [...(byDay.get(item.day) ?? []), item]);
  const today = toDateTimeLocalValue(now, tz).slice(0, 10);
  const time = (item: CalendarItem) => (item.at ? toDateTimeLocalValue(item.at, tz).slice(11, 16) : null);
  const weeks = monthGrid(ym);
  const label = monthLabel(ym);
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
          <nav aria-label="Month" className="flex gap-2">
            <Link href={`/tasks/calendar?month=${formatYearMonth(addMonths(ym, -1))}`} className={buttonStyles.secondary} aria-label={`Previous month, ${monthLabel(addMonths(ym, -1))}`}>
              <ChevronLeft className="size-4" />
              Previous
            </Link>
            <Link href="/tasks/calendar" className={buttonStyles.secondary}>
              Today
            </Link>
            <Link href={`/tasks/calendar?month=${formatYearMonth(addMonths(ym, 1))}`} className={buttonStyles.secondary} aria-label={`Next month, ${monthLabel(addMonths(ym, 1))}`}>
              Next
              <ChevronRight className="size-4" />
            </Link>
          </nav>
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
                    className={`h-28 border border-border p-1 align-top ${day.inMonth ? "" : "bg-surface-muted/60 text-muted-foreground"}`}
                  >
                    <span className={`mb-1 inline-flex size-6 items-center justify-center rounded-full text-xs ${isToday ? "bg-primary font-semibold text-primary-foreground" : ""}`}>
                      {day.day}
                    </span>
                    <div className="space-y-0.5">
                      {dayItems.map((item) => (
                        <CalendarItemLink key={item.key} item={item} time={time(item)} compact />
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
          <EmptyState message="Nothing scheduled this month." />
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
          Nothing scheduled this month. Items appear here when you give assignments, exams or tasks a date.
        </p>
      )}
    </div>
  );
}
