import "dotenv/config";
import { expect, test, type Page } from "@playwright/test";
import { Client } from "pg";
import { expectNoViolations, signUp } from "./helpers";

// A3 (ADR-044): one Suggestions page for Inbox and AI suggestions.
//
// No feature produces AI suggestions yet (A4 adds "Suggest topics"), so the
// AI test puts rows into the database directly, exactly as
// proposeSuggestions stores them. Everything after that goes through the UI.

async function sql<T = unknown>(text: string, values: unknown[] = []): Promise<T[]> {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    return (await client.query(text, values)).rows as T[];
  } finally {
    await client.end();
  }
}

async function seedAISuggestions(email: string, autonomy: "SUGGEST_ONLY" | "AUTO_LOW_RISK") {
  const [{ id: userId }] = await sql<{ id: string }>(`select id from "user" where email = $1`, [email]);
  const tag = Math.random().toString(36).slice(2, 10);
  const space = `sp${tag}`, topic = `tp${tag}`, resource = `rs${tag}`;
  await sql(`update profile set "aiAutonomy" = $2, "aiEnabledAt" = now() where "userId" = $1`, [userId, autonomy]);
  await sql(`insert into learning_space (id, "userId", title, icon, color, "updatedAt") values ($1, $2, 'Algorithms', 'book', 'teal', now())`, [space, userId]);
  await sql(`insert into topic (id, "userId", "learningSpaceId", name, "updatedAt") values ($1, $2, $3, 'Recursion', now())`, [topic, userId, space]);
  await sql(`insert into resource (id, "userId", type, title, "updatedAt") values ($1, $2, 'NOTE', 'Merge sort notes', now())`, [resource, userId]);
  const add = (kind: string, payload: object, risk: string) =>
    sql(`insert into suggested_action (id, "userId", kind, payload, "proposedBy", "riskLevel", "updatedAt") values ($1, $2, $3::"SuggestedActionKind", $4, 'ai', $5::"SuggestionRisk", now())`, [
      `sg${kind.length}${tag}${Math.random().toString(36).slice(2, 6)}`,
      userId,
      kind,
      JSON.stringify(payload),
      risk,
    ]);
  await add("LINK_RESOURCE_TOPIC", { resourceId: resource, topicId: topic, reason: "Your note is about recursive sorting.", quote: null }, "LOW");
  await add("CREATE_TOPIC", { scope: { kind: "space", id: space }, name: "Merge sort", parentId: null, reason: "Your notes cover it.", quote: "Merge sort splits a list in half" }, "NORMAL");
  return { space, topic, resource };
}

async function openSuggestions(page: Page) {
  await page.goto("/suggestions");
  await expect(page.getByRole("heading", { level: 1, name: "Suggestions" })).toBeVisible();
}

test("an Inbox suggestion can be added from the Suggestions page", async ({ page }) => {
  await signUp(page, "Suggestions Inbox");
  await page.goto("/inbox");
  await page.getByLabel("Announcement text").fill("Lab report\nSubmit by 20 June 2030.");
  await page.getByRole("button", { name: "Add to inbox" }).click();
  await expect(page.getByText("Added “Lab report” to your inbox.")).toBeVisible();

  // The nav says one thing is waiting.
  // (Checked on the link itself: on phones the menu is closed.)
  await expect(page.locator('a[href="/suggestions"]').first()).toHaveText("Suggestions1 waiting");

  await openSuggestions(page);
  const item = page.getByRole("listitem").filter({ hasText: "from the Inbox announcement" });
  await expect(item.getByText("Inbox rules")).toBeVisible();
  await item.getByLabel("Add as").selectOption("TASK");
  await item.getByLabel("Time").fill("17:00");
  await item.getByRole("button", { name: "Add", exact: true }).click();

  // The card leaves the list and the decision is listed below.
  await expect(page.getByText("Nothing waits for you.", { exact: false })).toBeVisible();
  await expect(page.getByRole("region", { name: "Recently decided" }).getByText("Accepted")).toBeVisible();
  await page.goto("/tasks");
  await expect(page.getByText("Lab report").first()).toBeVisible();
});

test("AI suggestions wait for approval: a topic is renamed and added, a link is dismissed", async ({ page }) => {
  const email = await signUp(page, "Suggestions AI");
  const { space } = await seedAISuggestions(email, "SUGGEST_ONLY");

  await openSuggestions(page);
  await expect(page.getByText("Suggest only: nothing AI suggests happens", { exact: false })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Done by AI" })).toHaveCount(0);
  const topicCard = page.getByRole("listitem").filter({ hasText: "Add the topic Merge sort" });
  await expect(topicCard.getByText("Written by AI")).toBeAttached();
  await expect(topicCard.getByText("“Merge sort splits a list in half”")).toBeVisible();
  await expectNoViolations(page);

  // Nothing happened yet: the space has only its own topic.
  await page.goto(`/learn/${space}`);
  await expect(page.getByText("Merge sort", { exact: true })).toHaveCount(0);

  await openSuggestions(page);
  await topicCard.getByLabel("Topic name").fill("Merge sort and divide and conquer");
  await topicCard.getByRole("button", { name: "Add topic" }).click();
  await expect(page.getByText("Done. It's listed under “Recently decided”.")).toBeVisible();
  await expect(page).toHaveURL(/\/suggestions\?done=accepted$/);

  const linkCard = page.getByRole("listitem").filter({ hasText: "Link the Library item Merge sort notes" });
  await linkCard.getByRole("button", { name: "Dismiss" }).click();
  await expect(page.getByText("Dismissed. Nothing was changed.")).toBeVisible();
  await expect(page.getByText("Nothing waits for you.", { exact: false })).toBeVisible();

  await page.goto(`/learn/${space}`);
  await expect(page.getByText("Merge sort and divide and conquer").first()).toBeVisible();
});

test("with Auto for low-risk, a link AI added is listed with Undo; batch dismiss clears the rest", async ({ page }) => {
  const email = await signUp(page, "Suggestions Auto");
  const { resource, topic } = await seedAISuggestions(email, "AUTO_LOW_RISK");
  // As proposeSuggestions would have done for a LOW-risk link: run it, then list it under Done by AI.
  const [{ id: linkId }] = await sql<{ id: string }>(`insert into resource_link (id, "userId", "resourceId", "topicId") select 'rl' || $1, "userId", $1, $2 from resource where id = $1 returning id`, [resource, topic]);
  await sql(`update suggested_action set status = 'ACCEPTED', "autoRun" = true, "decidedAt" = now(), "executedAt" = now(), "resultType" = 'resource_link', "resultId" = $2 where kind = 'LINK_RESOURCE_TOPIC' and payload->>'resourceId' = $1`, [resource, linkId]);

  await openSuggestions(page);
  await expect(page.getByText("Auto for low-risk: AI adds links", { exact: false })).toBeVisible();
  const done = page.getByRole("region", { name: "Done by AI" });
  await expect(done.getByText("Link the Library item Merge sort notes to the topic Recursion")).toBeVisible();
  await expectNoViolations(page);
  await done.getByRole("button", { name: "Undo: link Merge sort notes to Recursion" }).click();
  await expect(done.getByText("Undone")).toBeVisible();
  expect(await sql(`select id from resource_link where id = $1`, [linkId])).toHaveLength(0);

  // The topic suggestion still waits; batch-dismiss it.
  await page.getByLabel("Select: add topic Merge sort").check();
  await page.getByRole("button", { name: "Dismiss selected" }).click();
  await expect(page.getByText("Dismissed 1 suggestion.")).toBeVisible();
  await expect(page.getByText("Nothing waits for you.", { exact: false })).toBeVisible();
});
