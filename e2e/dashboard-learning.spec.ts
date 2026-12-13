import { expect, test } from "@playwright/test";
import { expectNoViolations, signUp } from "./helpers";

const iso = (d: Date) => d.toISOString().slice(0, 10);

test("Quick Capture saves to the Library, and the dashboard shows goals due soon, saved resources and topics to review", async ({ page, browser }) => {
  await signUp(page, "Dashboard Learner");
  await page.goto("/dashboard");
  const capture = page.getByRole("region", { name: "Quick Capture" });
  await expect(page.getByRole("region", { name: "Saved resources" }).getByText(/Try Quick Capture above/)).toBeVisible();

  // Refused: empty, and addresses that aren't web pages.
  await capture.getByRole("button", { name: "Save" }).click();
  await expect(capture.getByText("Paste a link or type something to save.")).toBeVisible();
  await capture.getByLabel("Paste a link or type a title").fill("javascript:alert(1)");
  await capture.getByRole("button", { name: "Save" }).click();
  await expect(capture.getByText("Only web links starting with http:// or https:// can be saved.")).toBeVisible();

  // A YouTube link becomes a video; a bare address a link; plain words are kept as text.
  await capture.getByLabel("Paste a link or type a title").fill("https://youtu.be/dQw4w9WgXcQ");
  await capture.getByRole("button", { name: "Save" }).click();
  await expect(capture.getByRole("status")).toContainText("Saved to your Library as a video");
  await capture.getByLabel("Paste a link or type a title").fill("developer.mozilla.org/en-US/docs/Web/CSS");
  await capture.getByRole("button", { name: "Save" }).click();
  await expect(capture.getByRole("status")).toContainText("as a link: developer.mozilla.org/en-US/docs/Web/CSS");
  await capture.getByLabel("Paste a link or type a title").fill("Ask Abebe about the heap exercise");
  await capture.getByRole("button", { name: "Save" }).click();
  await expect(capture.getByRole("status")).toContainText("Saved to your Library: Ask Abebe about the heap exercise");
  await expect(capture.getByLabel("Paste a link or type a title")).toHaveValue("");

  const saved = page.getByRole("region", { name: "Saved resources" });
  await expect(saved.getByRole("link", { name: "Ask Abebe about the heap exercise" })).toBeVisible();
  await expect(saved.getByText(/YouTube video · youtu\.be/)).toBeVisible();
  await capture.getByRole("link", { name: "Add details" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Edit Library entry" })).toBeVisible();

  // A space with a goal due in 3 days and a topic marked "Needs review".
  await page.goto("/learn/new");
  await page.getByLabel("Name").fill("Data Structures");
  await page.getByRole("button", { name: "Create space" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Data Structures" })).toBeVisible();
  const addGoal = page.getByRole("region", { name: "Add a goal" });
  await addGoal.getByLabel("Goal", { exact: true }).fill("Finish the heaps chapter");
  await addGoal.getByLabel("Target date").fill(iso(new Date(Date.now() + 3 * 86_400_000)));
  await page.getByRole("button", { name: "Add goal" }).click();
  await expect(page.getByText("Goal added.")).toBeVisible();
  await addGoal.getByLabel("Goal", { exact: true }).fill("Someday: tries");
  await page.getByRole("button", { name: "Add goal" }).click();
  await expect(page.getByText("Goal added.")).toBeVisible();
  await page.getByRole("region", { name: "Topics" }).getByLabel("Topic", { exact: true }).fill("Heaps");
  await page.getByRole("button", { name: "Add topic" }).click();
  await expect(page.getByText("Topic added.")).toBeVisible();
  await page.getByLabel("Understanding of Heaps").selectOption("NEEDS_REVIEW");
  await page.getByRole("button", { name: "Set understanding of Heaps" }).click();
  await expect(page.getByLabel("Understanding of Heaps")).toHaveValue("NEEDS_REVIEW");

  await page.goto("/dashboard");
  const goals = page.getByRole("region", { name: "Goals due soon" });
  await expect(goals.getByRole("link", { name: "Finish the heaps chapter" })).toBeVisible();
  await expect(goals.getByText(/Due in [23] days/)).toBeVisible();
  await expect(goals.getByText("Someday: tries")).toHaveCount(0);
  const review = page.getByRole("region", { name: "Topics that need review" });
  await expect(review.getByRole("link", { name: "Heaps" })).toBeVisible();
  await expect(review.getByText("Data Structures")).toBeVisible();
  await expectNoViolations(page);

  // Another student's dashboard shows none of it.
  const other = await browser.newContext();
  const intruder = await other.newPage();
  await signUp(intruder, "Other Learner");
  await intruder.goto("/dashboard");
  await expect(intruder.getByText("Finish the heaps chapter")).toHaveCount(0);
  await expect(intruder.getByText("Ask Abebe about the heap exercise")).toHaveCount(0);
  await expect(intruder.getByRole("region", { name: "Topics that need review" }).getByText(/Add topics to a Learning Space/)).toBeVisible();
  await other.close();
});
