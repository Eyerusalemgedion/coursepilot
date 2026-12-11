import "server-only";
import { after } from "next/server";
import type { RelevanceTrigger } from "@/generated/prisma/client";
import { recalculateRelevance } from "./service";

/**
 * Re-sorts the student's Inbox after the response is sent, so saving a course
 * or a program never waits on it (ADR-032). Called from the Studies, Terms and
 * Courses actions. A failure is logged and changes nothing; the next profile
 * change runs it again.
 */
export function queueInboxRecalculation(userId: string, trigger: RelevanceTrigger) {
  after(async () => {
    try {
      await recalculateRelevance(userId, trigger);
    } catch (error) {
      console.error("Inbox recalculation failed", error);
    }
  });
}
