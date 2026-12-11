import { AppNav } from "@/components/layout/app-nav";
import { buttonStyles } from "@/components/ui/button-styles";
import { signOut } from "@/modules/auth/actions";
import { getProfile } from "@/modules/profile/service";
import { requireUser } from "@/server/session";

// Shell for every signed-in page. Pages still call requireUser() themselves:
// a layout check alone does not re-run on every client-side navigation.
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const profile = await getProfile(user.id);

  return (
    <div
      data-theme={profile.theme.toLowerCase()}
      className="flex min-h-screen flex-1 flex-col bg-background text-foreground md:flex-row"
    >
      <AppNav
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
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
