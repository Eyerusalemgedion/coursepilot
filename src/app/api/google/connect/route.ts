import { NextResponse } from "next/server";
import { startConnect } from "@/modules/classroom/service";
import { env, googleConfig } from "@/server/env";
import { requireUser } from "@/server/session";

// Settings > "Connect Google Classroom" links here. Sends the student to
// Google's consent screen for read-only Classroom access (ADR-027).
export async function GET() {
  const user = await requireUser();
  if (!googleConfig()) return NextResponse.redirect(new URL("/settings?classroom=unavailable#classroom", env().BETTER_AUTH_URL));
  return NextResponse.redirect(await startConnect(user.id));
}
