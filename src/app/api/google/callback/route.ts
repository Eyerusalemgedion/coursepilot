import { NextResponse } from "next/server";
import { finishConnect } from "@/modules/classroom/service";
import { env } from "@/server/env";
import { requireUser } from "@/server/session";

// Google sends the student back here after the consent screen. Only a fixed
// outcome word goes into the redirect, never text from the request.
export async function GET(request: Request) {
  const user = await requireUser();
  const params = new URL(request.url).searchParams;
  const { outcome } = await finishConnect(user.id, { state: params.get("state"), code: params.get("code"), error: params.get("error") });
  return NextResponse.redirect(new URL(`/settings?classroom=${outcome}#classroom`, env().BETTER_AUTH_URL));
}
