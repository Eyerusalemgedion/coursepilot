"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import * as z from "zod";
import { auth } from "@/server/auth";
import { fail, type ActionResult } from "@/lib/action-result";
import { SignInSchema, SignUpSchema } from "./schema";

// `values` echoes back what the user typed (never the password), because React
// resets a form after its action runs and we don't want them to retype it.
export type AuthFormState =
  | (ActionResult & { values?: { name?: string; email?: string } })
  | undefined;

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function isClientError(error: unknown): boolean {
  // Better Auth throws APIError with an HTTP status for expected failures
  // (bad credentials, email already registered). Anything else is unexpected.
  const status = (error as { statusCode?: number })?.statusCode;
  return typeof status === "number" && status >= 400 && status < 500;
}

export async function signUp(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const values = { name: text(formData, "name"), email: text(formData, "email") };
  const parsed = SignUpSchema.safeParse({ ...values, password: formData.get("password") });
  if (!parsed.success) {
    return { ...fail("Please fix the highlighted fields.", z.flattenError(parsed.error).fieldErrors), values };
  }

  try {
    await auth.api.signUpEmail({ body: parsed.data, headers: await headers() });
  } catch (error) {
    if (isClientError(error)) {
      // Deliberately vague: don't reveal whether an email is registered.
      return { ...fail("Could not create an account with these details."), values };
    }
    console.error("signUp failed", error);
    return { ...fail("Something went wrong. Please try again."), values };
  }
  redirect("/dashboard");
}

export async function signIn(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const values = { email: text(formData, "email") };
  const parsed = SignInSchema.safeParse({ ...values, password: formData.get("password") });
  if (!parsed.success) {
    return { ...fail("Please fix the highlighted fields.", z.flattenError(parsed.error).fieldErrors), values };
  }

  try {
    await auth.api.signInEmail({ body: parsed.data, headers: await headers() });
  } catch (error) {
    if (isClientError(error)) return { ...fail("Incorrect email or password."), values };
    console.error("signIn failed", error);
    return { ...fail("Something went wrong. Please try again."), values };
  }
  redirect("/dashboard");
}

export async function signOut(): Promise<void> {
  await auth.api.signOut({ headers: await headers() });
  redirect("/sign-in");
}
