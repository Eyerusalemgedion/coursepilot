import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";

test("a student models a term, course and assignment and sees the deadline on the dashboard", async ({ page }) => {
  await signUp(page, "Academic Tester");

  // Term
  await page.goto("/academic");
  await expect(page.getByText("No courses yet.", { exact: false })).toBeVisible();
  await page.getByLabel("Term name").fill("Fall 2026");
  await page.getByLabel("Start date").fill("2026-09-01");
  await page.getByLabel("End date").fill("2026-08-01");
  await page.getByRole("button", { name: "Add term" }).click();
  await expect(page.getByText("End date must be on or after the start date.")).toBeVisible();
  await expect(page.getByLabel("Term name")).toHaveValue("Fall 2026");
  await page.getByLabel("End date").fill("2026-12-20");
  await page.getByRole("button", { name: "Add term" }).click();
  await expect(page.getByRole("status")).toContainText("Term added.");
  await expect(page.getByText("Tue, Sep 1, 2026 to Sun, Dec 20, 2026")).toBeVisible();

  // Course
  await page.getByRole("link", { name: "Add course" }).first().click();
  await page.getByLabel("Course title").fill("Data Structures");
  await page.getByLabel("Course code").fill("CS201");
  await page.getByLabel("Credits").fill("3.5");
  await page.getByLabel("Term").selectOption({ label: "Fall 2026" });
  await page.getByRole("button", { name: "Add course" }).click();
  await expect(page).toHaveURL(/\/academic\/courses\/[^/]+$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Data Structures");
  await expect(page.getByText("CS201 · Fall 2026 · 3.5 credits")).toBeVisible();

  // Assignment, due in the future so it is "pending" and not overdue.
  const due = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
  await page.getByLabel("Assignment title").fill("Linked list lab");
  await page.getByLabel("Due").fill(`${due}T23:59`);
  await page.getByLabel("Weight (%)").fill("10");
  await page.getByRole("button", { name: "Add assignment" }).click();
  await expect(page.getByRole("status")).toContainText("Assignment added.");
  await expect(page.getByText("Linked list lab", { exact: true })).toBeVisible();
  await expect(page.getByText("10% of grade")).toBeVisible();

  // Dashboard shows the real course and deadline.
  await page.goto("/dashboard");
  await expect(page.getByRole("link", { name: "CS201 · Data Structures 1 pending" })).toBeVisible();
  await expect(page.getByText("Linked list lab", { exact: true })).toBeVisible();

  // Deadlines page: mark it submitted and it leaves the pending list.
  await page.goto("/academic/deadlines");
  await page.getByRole("button", { name: "Mark submitted: Linked list lab" }).click();
  await expect(page.getByText("No pending assignments.", { exact: false })).toBeVisible();

  // Drop the course: its records stay, it leaves upcoming lists, and the history says when.
  await page.goto("/academic");
  await page.getByRole("link", { name: /Data Structures/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Data Structures");
  await page.getByLabel("Dropped on").fill("2026-10-03");
  await page.getByLabel("Note").fill("Too many credits");
  await page.getByRole("button", { name: "Drop course" }).click();
  await expect(page.getByRole("heading", { name: /You dropped this course on/ })).toBeVisible();
  await expect(page.getByText("Linked list lab", { exact: true })).toBeAttached(); // kept (under Submitted)
  await expect(page.getByText("Dropped: Too many credits")).toBeVisible();

  await page.goto("/academic/courses/history");
  await expect(page.getByRole("heading", { level: 2, name: "Fall 2026" })).toBeVisible();
  await expect(page.getByText("Dropped: Too many credits")).toBeVisible();
  await page.getByRole("link", { name: "Data Structures" }).click();

  // Re-add it.
  await page.getByText("Add this course again").click();
  await page.getByLabel("Added again on").fill("2026-10-10");
  await page.getByRole("button", { name: "Add course again" }).click();
  await expect(page.getByText("Added again after being dropped")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Drop this course" })).toBeVisible();

  // Delete needs the title typed; a wrong title is refused.
  await page.getByText("Delete this course permanently").click();
  await page.getByLabel('Type "Data Structures" to confirm').fill("Data");
  await page.getByRole("button", { name: "Delete course permanently" }).click();
  await expect(page.getByText("This doesn't match the course title.")).toBeVisible();
  await page.getByLabel('Type "Data Structures" to confirm').fill("data structures");
  await page.getByRole("button", { name: "Delete course permanently" }).click();
  await expect(page).toHaveURL(/\/academic$/);
  await expect(page.getByText("No courses yet.", { exact: false })).toBeVisible();
});

test("one student cannot open another student's course", async ({ browser }) => {
  const owner = await browser.newContext();
  const ownerPage = await owner.newPage();
  await signUp(ownerPage, "Owner");
  await ownerPage.goto("/academic/courses/new");
  await ownerPage.getByLabel("Course title").fill("Private course");
  await ownerPage.getByRole("button", { name: "Add course" }).click();
  await expect(ownerPage.getByRole("heading", { level: 1 })).toContainText("Private course");
  const courseUrl = new URL(ownerPage.url()).pathname;

  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await signUp(otherPage, "Other");
  // Another user's course looks exactly like a course that doesn't exist.
  for (const path of [courseUrl, `${courseUrl}/edit`]) {
    const response = await otherPage.goto(path);
    // Usually 404; Next.js may already have started streaming (200 + noindex),
    // so the test checks what is shown rather than the status code.
    expect([200, 404]).toContain(response?.status());
    await expect(otherPage.getByRole("heading", { name: "Page not found" })).toBeVisible();
    await expect(otherPage.getByText("Private course")).toHaveCount(0);
  }

  await owner.close();
  await other.close();
});

test("a student adds an exam, enters the result and sees the grade so far", async ({ page }) => {
  await signUp(page, "Exam Tester");
  await page.goto("/academic/courses/new");
  await page.getByLabel("Course title").fill("Calculus");
  await page.getByRole("button", { name: "Add course" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Calculus");
  await expect(page.getByText("No marks yet.", { exact: false })).toBeVisible();

  const examDay = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
  await page.getByLabel("Exam or quiz title").fill("Midterm");
  await page.getByLabel("Date and time").fill(`${examDay}T09:00`);
  await page.getByLabel("Location").fill("Hall B");
  await page.getByLabel("Weight of grade (%)").fill("30");
  await page.getByRole("button", { name: "Add exam or quiz" }).click();
  await expect(page.getByText("Exam or quiz added.")).toBeVisible();
  await expect(page.getByText("In 5 days", { exact: false })).toBeVisible();

  // It shows on Deadlines and on the dashboard while it has no result.
  await page.goto("/academic/deadlines");
  await expect(page.getByText("Midterm", { exact: true })).toBeVisible();
  await page.goto("/dashboard");
  await expect(page.getByText("Midterm", { exact: true })).toBeVisible();

  // Enter the result: validation first, then a real mark.
  await page.goto("/academic/deadlines");
  await page.getByRole("link", { name: "Add result: Midterm" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Midterm");
  await page.getByLabel("Your score").fill("42");
  await page.getByRole("button", { name: "Save result" }).click();
  await expect(page.getByText("Enter what the score is out of.")).toBeVisible();
  await expect(page.getByLabel("Your score")).toHaveValue("42");
  await page.getByLabel("Out of").fill("50");
  await page.getByLabel("Grade", { exact: true }).fill("A-");
  await page.getByRole("button", { name: "Save result" }).click();
  await expect(page.getByRole("status")).toContainText("Result saved.");

  // Grade so far on the course page; the marked exam leaves the upcoming list.
  await page.getByRole("link", { name: "Calculus" }).click();
  await expect(page.getByText("84%", { exact: true })).toBeVisible();
  await expect(page.getByText("covering 30% of the course", { exact: false })).toBeVisible();
  await expect(page.getByText("Result: 42 / 50 (84%) · A-")).toBeVisible();
  await page.goto("/academic/deadlines");
  await expect(page.getByText("No upcoming exams or quizzes.", { exact: false })).toBeVisible();

  // The dashboard's Course progress card uses the same recorded mark.
  await page.goto("/dashboard");
  await expect(page.getByText("Grade so far 84%")).toBeVisible();
});
