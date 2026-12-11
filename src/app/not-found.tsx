import Link from "next/link";
import { buttonStyles } from "@/components/ui/button-styles";

export default function NotFound() {
  return (
    <main id="main" className="flex flex-1 flex-col items-center justify-center px-6 py-24 text-center">
      <p className="text-sm font-medium text-primary">404</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">Page not found</h1>
      <p className="mt-2 max-w-sm text-muted-foreground">
        The page you are looking for doesn&apos;t exist, or you don&apos;t have access to it.
      </p>
      <Link href="/" className={`${buttonStyles.primary} mt-6`}>Go to the home page</Link>
    </main>
  );
}
