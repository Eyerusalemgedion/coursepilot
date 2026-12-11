import type { Metadata } from "next";
import { SignInForm } from "@/modules/auth/auth-forms";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <>
      <h1 className="mb-1 text-xl font-semibold">Welcome back</h1>
      <p className="mb-6 text-sm text-muted-foreground">Sign in to continue your learning.</p>
      <SignInForm />
    </>
  );
}
