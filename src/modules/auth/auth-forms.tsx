"use client";

import Link from "next/link";
import { useActionState } from "react";
import { buttonStyles } from "@/components/ui/button-styles";
import { FormAlert, PasswordField, TextField } from "@/components/ui/form";
import { signIn, signUp, type AuthFormState } from "./actions";

export function SignUpForm() {
  const [state, action, pending] = useActionState<AuthFormState, FormData>(signUp, undefined);
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  const values = state?.values;
  return (
    <form action={action} className="space-y-4" noValidate>
      {state && !state.ok && <FormAlert tone="error">{state.error}</FormAlert>}
      <TextField label="Name" name="name" defaultValue={values?.name} autoComplete="name" required maxLength={100} errors={errors?.name} />
      <TextField label="Email" name="email" defaultValue={values?.email} type="email" autoComplete="email" required errors={errors?.email} />
      <PasswordField label="Password" name="password" autoComplete="new-password" required minLength={8} maxLength={128} errors={errors?.password} hint="At least 8 characters." />
      <button type="submit" disabled={pending} className={`${buttonStyles.primary} w-full`}>
        {pending ? "Creating account…" : "Create account"}
      </button>
      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/sign-in" className="font-medium text-primary hover:underline">Sign in</Link>
      </p>
    </form>
  );
}

export function SignInForm() {
  const [state, action, pending] = useActionState<AuthFormState, FormData>(signIn, undefined);
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  const values = state?.values;
  return (
    <form action={action} className="space-y-4" noValidate>
      {state && !state.ok && <FormAlert tone="error">{state.error}</FormAlert>}
      <TextField label="Email" name="email" defaultValue={values?.email} type="email" autoComplete="email" required errors={errors?.email} />
      <PasswordField label="Password" name="password" autoComplete="current-password" required errors={errors?.password} />
      <button type="submit" disabled={pending} className={`${buttonStyles.primary} w-full`}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
      <p className="text-center text-sm text-muted-foreground">
        New to CoursePilot?{" "}
        <Link href="/sign-up" className="font-medium text-primary hover:underline">Create an account</Link>
      </p>
    </form>
  );
}
