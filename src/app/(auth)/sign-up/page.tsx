import type { Metadata } from "next";
import Link from "next/link";
import { SignUpForm } from "@/modules/auth/auth-forms";

export const metadata: Metadata = { title: "Create your account" };

export default function SignUpPage() {
  return (
    <>
      <h1 className="mb-1 text-xl font-semibold">Create your account</h1>
      <p className="mb-6 text-sm text-muted-foreground">Your learning record belongs to you, wherever you study.</p>
      <SignUpForm />
      <p className="mt-4 text-xs text-muted-foreground">
        We store your name, email and what you add, only to run your account. Nothing is sold or shared.{" "}
        <Link href="/privacy" className="font-medium text-primary underline-offset-4 hover:underline">What we collect</Link>
      </p>
    </>
  );
}
