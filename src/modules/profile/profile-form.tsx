"use client";

import { useActionState } from "react";
import { buttonStyles } from "@/components/ui/button-styles";
import { FieldMessage, FormAlert, inputStyles, SelectField, TextField } from "@/components/ui/form";
import { updateProfileAction, type ProfileFormState } from "./actions";

type ProfileFormProps = {
  profile: {
    displayName: string | null;
    timezone: string;
    educationLevel: string | null;
    bio: string | null;
    theme: string;
    aiAutonomy: string;
  };
  timeZones: string[];
};

const EDUCATION_OPTIONS = [
  ["", "Prefer not to say"],
  ["SECONDARY", "Secondary school"],
  ["UNDERGRADUATE", "Undergraduate"],
  ["POSTGRADUATE", "Postgraduate"],
  ["SELF_LEARNER", "Independent learner"],
  ["OTHER", "Other"],
] as const;

const THEME_OPTIONS = [
  ["SYSTEM", "Match my device"],
  ["LIGHT", "Light"],
  ["DARK", "Dark"],
] as const;

const AI_OPTIONS = [
  ["SUGGEST_ONLY", "Suggest only", "AI only makes suggestions. It never changes your records."],
  ["ASK_EACH_TIME", "Ask each time", "AI can prepare changes, and asks you before applying each one."],
  ["AUTO_LOW_RISK", "Auto-apply low-risk changes", "AI may add links between your items (like a resource to a topic), each listed with Undo. Everything else, including deleting and academic changes, still needs your approval."],
] as const;

export function ProfileForm({ profile, timeZones }: ProfileFormProps) {
  const [state, action, pending] = useActionState<ProfileFormState, FormData>(updateProfileAction, undefined);
  const errors = state && !state.ok ? state.fieldErrors : undefined;

  return (
    <form action={action} className="space-y-6">
      {state && !state.ok && <FormAlert tone="error">{state.error}</FormAlert>}
      {state?.ok && <FormAlert tone="success">Your profile was saved.</FormAlert>}

      <fieldset className="space-y-4 rounded-xl border border-border bg-surface p-5">
        <legend className="px-1 text-sm font-semibold">Profile</legend>
        <TextField label="Display name" name="displayName" defaultValue={profile.displayName ?? ""} maxLength={100} errors={errors?.displayName} hint="Shown on your dashboard. Leave empty to use your account name." />
        <SelectField label="Education level" name="educationLevel" defaultValue={profile.educationLevel ?? ""} options={EDUCATION_OPTIONS} errors={errors?.educationLevel} />
        <div className="space-y-1.5">
          <label htmlFor="bio" className="block text-sm font-medium">Bio</label>
          <textarea id="bio" name="bio" rows={3} maxLength={500} defaultValue={profile.bio ?? ""} className={inputStyles} aria-invalid={errors?.bio ? true : undefined} />
          <FieldMessage id="bio" errors={errors?.bio} hint="Optional, up to 500 characters." />
        </div>
      </fieldset>

      <fieldset className="space-y-4 rounded-xl border border-border bg-surface p-5">
        <legend className="px-1 text-sm font-semibold">Preferences</legend>
        <SelectField label="Time zone" name="timezone" defaultValue={profile.timezone} options={timeZones.map((z) => [z, z.replaceAll("_", " ")] as const)} errors={errors?.timezone} hint="Used for dates, deadlines and your greeting." />
        <SelectField label="Theme" name="theme" defaultValue={profile.theme} options={THEME_OPTIONS} errors={errors?.theme} />
        <div className="space-y-2">
          <p className="text-sm font-medium" id="ai-label">AI autonomy</p>
          <p className="text-xs text-muted-foreground">How far AI may go once AI suggestions arrive. Turning AI on or off is in the AI section below.</p>
          <div role="radiogroup" aria-labelledby="ai-label" className="space-y-2">
            {AI_OPTIONS.map(([value, label, description]) => (
              <label key={value} className="flex cursor-pointer gap-3 rounded-lg border border-border p-3 hover:bg-surface-muted has-[:checked]:border-primary has-[:checked]:bg-accent">
                <input type="radio" name="aiAutonomy" value={value} defaultChecked={profile.aiAutonomy === value} className="mt-1 accent-[var(--primary)]" />
                <span>
                  <span className="block text-sm font-medium">{label}</span>
                  <span className="block text-xs text-muted-foreground">{description}</span>
                </span>
              </label>
            ))}
          </div>
          <FieldMessage id="aiAutonomy" errors={errors?.aiAutonomy} />
        </div>
      </fieldset>

      <button type="submit" disabled={pending} className={buttonStyles.primary}>
        {pending ? "Saving…" : "Save changes"}
      </button>
    </form>
  );
}
