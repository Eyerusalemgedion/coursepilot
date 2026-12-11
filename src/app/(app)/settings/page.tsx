import type { Metadata } from "next";
import { ProfileForm } from "@/modules/profile/profile-form";
import { getProfile } from "@/modules/profile/service";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser();
  const profile = await getProfile(user.id);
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
      <section className="rounded-xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold">Your data</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Exporting your data and deleting your account are planned for Phase 6. Until then they are not available here.
        </p>
      </section>
    </div>
  );
}
