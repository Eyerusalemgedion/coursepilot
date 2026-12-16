import type { Metadata } from "next";
import { ProfileForm } from "@/modules/profile/profile-form";
import { getProfile } from "@/modules/profile/service";
import { formatDateTime } from "@/lib/dates";
import { ClassroomCard } from "@/modules/classroom/classroom-card";
import { CONNECT_MESSAGES } from "@/modules/classroom/schema";
import { getClassroomState } from "@/modules/classroom/service";
import { listCourses } from "@/modules/courses/service";
import { FeedCard } from "@/modules/feeds/feed-card";
import { listFeeds } from "@/modules/feeds/service";
import { TelegramCard } from "@/modules/telegram/telegram-card";
import { getTelegramLink } from "@/modules/telegram/service";
import { googleConfig, telegramConfig } from "@/server/env";
import { requireUser } from "@/server/session";
import { AISettingsCard } from "@/modules/ai/ai-settings-card";
import { getAIStatus, getAIUsage } from "@/modules/ai/service";
import { formatUsd } from "@/server/ai/pricing";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage({ searchParams }: PageProps<"/settings">) {
  const user = await requireUser();
  const [profile, telegramLink, feeds, classroom, courses, aiStatus, aiUsage] = await Promise.all([
    getProfile(user.id),
    getTelegramLink(user.id),
    listFeeds(user.id),
    getClassroomState(user.id),
    listCourses(user.id),
    getAIStatus(user.id),
    getAIUsage(user.id),
  ]);
  const outcome = (await searchParams).classroom;
  const classroomFlash = typeof outcome === "string" ? (CONNECT_MESSAGES[outcome] ?? null) : null;
  const telegram = telegramConfig();
  const timeZones = Intl.supportedValuesOf("timeZone");
  if (!timeZones.includes(profile.timezone)) timeZones.unshift(profile.timezone);

  return (
    <div className="max-w-2xl space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">Signed in as {user.email}.</p>
      </header>
      <ProfileForm
        profile={{
          displayName: profile.displayName,
          timezone: profile.timezone,
          educationLevel: profile.educationLevel,
          bio: profile.bio,
          theme: profile.theme,
          aiAutonomy: profile.aiAutonomy,
        }}
        timeZones={timeZones}
      />
      <AISettingsCard
        configured={aiStatus.configured}
        scripted={aiStatus.scripted}
        model={aiStatus.model}
        provider={aiStatus.provider}
        available={aiStatus.available}
        chosen={aiStatus.chosen}
        providerChanged={aiStatus.providerChanged}
        enabled={aiStatus.enabled}
        enabledSince={aiStatus.enabledAt ? formatDateTime(aiStatus.enabledAt, profile.timezone) : null}
        dailyLimit={aiStatus.dailyLimit}
        usage={{
          today: aiUsage.today,
          monthRequests: aiUsage.monthRequests,
          monthCost: formatUsd(aiUsage.monthCostMicros),
          monthTokens: aiUsage.monthTokens,
          recent: aiUsage.recent.map((r) => ({
            id: r.id,
            when: formatDateTime(r.createdAt, profile.timezone),
            feature: r.feature,
            status: r.status,
            model: r.answeredBy ?? r.model,
            tokens: r.tokens,
            cost: formatUsd(r.costMicros),
          })),
        }}
      />
      <section aria-labelledby="sources-heading" className="space-y-4 rounded-xl border border-border bg-surface p-5">
        <div>
          <h2 id="sources-heading" className="text-sm font-semibold">Connected sources</h2>
          <p className="mt-1 text-sm text-muted-foreground">Where your Inbox gets announcements from. You can always paste one on the Inbox page instead.</p>
        </div>
        <TelegramCard
          configured={telegram !== null}
          botUsername={telegram?.username ?? null}
          link={telegramLink ? { username: telegramLink.username, linkedAt: formatDateTime(telegramLink.linkedAt, profile.timezone) } : null}
        />
        <FeedCard
          feeds={feeds.map((f) => ({
            id: f.id,
            label: f.label,
            isMoodle: f.isMoodle,
            lastSync: f.lastSyncAt ? formatDateTime(f.lastSyncAt, profile.timezone) : null,
            lastError: f.lastError,
          }))}
        />
        <ClassroomCard
          configured={googleConfig() !== null}
          flash={classroomFlash}
          connection={
            classroom
              ? {
                  googleEmail: classroom.googleEmail,
                  lastSync: classroom.lastSyncAt ? formatDateTime(classroom.lastSyncAt, profile.timezone) : null,
                  lastError: classroom.lastError,
                  courses: classroom.courses,
                }
              : null
          }
          ownCourses={courses.map((c) => ({ id: c.id, label: c.code ? `${c.code} · ${c.title}` : c.title }))}
        />
        <p className="border-t border-border pt-3 text-sm text-muted-foreground">Coming later: Moodle forum announcements.</p>
      </section>
      <section className="rounded-xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold">Your data</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Exporting your data and deleting your account are planned for Phase 6. Until then they are not available here.
        </p>
      </section>
    </div>
  );
}
