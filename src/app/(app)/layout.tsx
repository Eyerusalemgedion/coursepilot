import Link from "next/link";
import { Bell } from "lucide-react";
import { AppNav } from "@/components/layout/app-nav";
import { buttonStyles } from "@/components/ui/button-styles";
import { signOut } from "@/modules/auth/actions";
import { getProfile } from "@/modules/profile/service";
import { countDueReminders } from "@/modules/reminders/service";
import { countPendingSuggestions } from "@/modules/suggestions/service";
import { requireUser } from "@/server/session";
import { themeFromProfile } from "@/lib/theme";

// Shell for every signed-in page. Pages still call requireUser() themselves:
// a layout check alone does not re-run on every client-side navigation.
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const [profile, dueReminders, pendingSuggestions] = await Promise.all([getProfile(user.id), countDueReminders(user.id, new Date()), countPendingSuggestions(user.id)]);

  return (
    <div
      className="flex min-h-screen flex-1 flex-col bg-background text-foreground md:flex-row"
    >
      <AppNav
        theme={themeFromProfile(profile.theme)}
        counts={{ suggestions: pendingSuggestions }}
        footer={
          <div className="space-y-2 px-3">
            <p className="truncate text-sm font-medium">{profile.displayName ?? user.name}</p>
            <p className="truncate text-xs text-muted-foreground">{user.email}</p>
            <form action={signOut}>
              <button type="submit" className={`${buttonStyles.secondary} w-full`}>
                Sign out
              </button>
            </form>
          </div>
        }
      />
      <main id="main" tabIndex={-1} className="flex-1 px-4 py-6 md:px-8 md:py-8">
        <div className="mx-auto max-w-6xl">
          {dueReminders > 0 && (
            <Link
              href="/reminders"
              className="mb-6 flex items-center gap-2 rounded-lg border border-primary/30 bg-accent px-4 py-2.5 text-sm font-medium text-accent-foreground hover:underline"
            >
              <Bell className="size-4" />
              You have {dueReminders} reminder{dueReminders === 1 ? "" : "s"}. View them.
            </Link>
          )}
          {children}
        </div>
      </main>
    </div>
  );
}
