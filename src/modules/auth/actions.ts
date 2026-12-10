"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import * as z from "zod";
import { auth } from "@/server/auth";
import { fail, type ActionResult } from "@/lib/action-result";
import { SignInSchema, SignUpSchema } from "./schema";

export type AuthFormState = ActionResult | undefined;

function isClientError(error: unknown): boolean {
  // Better Auth throws APIError with an HTTP status for expected failures
  // (bad credentials, email already registered). Anything else is unexpected.
  const status = (error as { statusCode?: number })?.statusCode;
  return typeof status === "number" && status >= 400 && status < 500;
}

export async function signUp(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = SignUpSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return fail("Please fix the highlighted fields.", z.flattenError(parsed.error).fieldErrors);
  }

  try {
    await auth.api.signUpEmail({ body: parsed.data, headers: await headers() });
  } catch (error) {
    if (isClientError(error)) {
      // Deliberately vague: don't reveal whether an email is registered.
      return fail("Could not create an account with these details.");
    }
    console.error("signUp failed", error);
    return fail("Something went wrong. Please try again.");
  }
  redirect("/dashboard");
}

export async function signIn(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = SignInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return fail("Please fix the highlighted fields.", z.flattenError(parsed.error).fieldErrors);
  }

  try {
    await auth.api.signInEmail({ body: parsed.data, headers: await headers() });
  } catch (error) {
    if (isClientError(error)) return fail("Incorrect email or password.");
    console.error("signIn failed", error);
    return fail("Something went wrong. Please try again.");
  }
  redirect("/dashboard");
}

export async function signOut(): Promise<void> {
  await auth.api.signOut({ headers: await headers() });
  redirect("/sign-in");
}
