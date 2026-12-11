import type { Metadata } from "next";
import { SignUpForm } from "@/modules/auth/auth-forms";

export const metadata: Metadata = { title: "Create your account" };

export default function SignUpPage() {
  return (
    <>
      <h1 className="mb-1 text-xl font-semibold">Create your account</h1>
      <p className="mb-6 text-sm text-muted-foreground">Your learning record belongs to you, wherever you study.</p>
      <SignUpForm />
    </>
  );
}
