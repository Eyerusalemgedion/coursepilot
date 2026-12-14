import { expect, test } from "@playwright/test";
import { expectNoViolations, signUp } from "./helpers";

test("a student records learning, links topics and evidence, and sees their understanding change", async ({ page }) => {
  await signUp(page, "Journal Tester");

  await page.goto("/journal");
  await expect(page.getByRole("heading", { level: 1, name: "Journal" })).toBeVisible();
  await expect(page.getByText("Nothing recorded yet.")).toBeVisible();

  // A space with a topic to write about.
  await page.goto("/learn/new");
  await page.getByLabel("Name").fill("Algorithms");
  await page.getByRole("button", { name: "Create space" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Algorithms" })).toBeVisible();
  await page.getByRole("region", { name: "Topics" }).getByLabel("Topic", { exact: true }).fill("Recursion");
  await page.getByRole("button", { name: "Add topic" }).click();
  await expect(page.getByText("Topic added.")).toBeVisible();

  // "Record learning" on the space fills in the space.
  await page.getByRole("link", { name: "Record learning", exact: true }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Record learning" })).toBeVisible();
  await expect(page.getByLabel("Learning Space")).toHaveValue(/.+/);

  // Validation: a title is required and the date can't be in the future.
  await page.getByLabel("Date").fill("2099-01-01");
  await page.getByRole("button", { name: "Save entry" }).click();
  await expect(page.getByText("Title is required.")).toBeVisible();
  await expect(page.getByText("The date can't be in the future.")).toBeVisible();

  await page.getByLabel("Date").fill(new Date().toISOString().slice(0, 10));
  await page.getByRole("radio", { name: /Practiced/ }).check({ force: true });
  await page.getByLabel("Title").fill("Recursion exercises");
  await page.getByLabel("Duration (minutes)").fill("45");
  await page.getByLabel("What I learned").fill("Write the base case first.");
  await page.getByLabel("What confused me").fill("Why the call stack overflows.");
  await page.getByRole("checkbox", { name: "Recursion" }).check();
  await page.getByLabel("Understanding now for Recursion").selectOption({ label: "Practiced" });
  await page.getByLabel("Upload a file").setInputFiles({ name: "solutions.md", mimeType: "text/markdown", buffer: Buffer.from("# Solutions\n\nfactorial, fibonacci") });
  await page.getByRole("button", { name: "Save entry" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Recursion exercises" })).toBeVisible();
  await expect(page.getByText("Practiced ·")).toBeVisible();
  await expect(page.getByText("45 min")).toBeVisible();
  await expect(page.getByText("Write the base case first.")).toBeVisible();
  await expect(page.getByText("Understanding changed with this entry")).toBeVisible();
  // The file went to the Library first and is linked here.
  await expect(page.getByRole("link", { name: "solutions", exact: true })).toBeVisible();
  await expectNoViolations(page);
  const entryUrl = page.url();

  // The topic shows its new level on the space page.
  await page.getByRole("link", { name: "Algorithms" }).click();
  await expect(page.getByRole("region", { name: "Topics" }).getByText("Practiced").first()).toBeVisible();
  await page.goto("/library");
  await expect(page.getByRole("link", { name: "solutions", exact: true })).toBeVisible();

  // Listed in the Journal; edit it.
  await page.goto("/journal");
  await expect(page.getByRole("link", { name: "Recursion exercises" })).toBeVisible();
  await page.goto(entryUrl);
  await page.getByRole("link", { name: "Edit" }).click();
  await expect(page.getByLabel("Title")).toHaveValue("Recursion exercises");
  await expect(page.getByRole("checkbox", { name: "Recursion" })).toBeChecked();
  await page.getByLabel("Title").fill("Recursion practice");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Recursion practice" })).toBeVisible();

  // Delete: the entry goes, the topic and the file stay.
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL(/\/journal$/);
  await expect(page.getByText("Nothing recorded yet.")).toBeVisible();
  await page.goto("/library");
  await expect(page.getByRole("link", { name: "solutions", exact: true })).toBeVisible();
});

test("the timeline groups entries by day and filters them, and courses, spaces and the dashboard show recent entries", async ({ page }) => {
  await signUp(page, "Timeline Tester");
  await page.goto("/learn/new");
  await page.getByLabel("Name").fill("Languages");
  await page.getByRole("button", { name: "Create space" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Languages" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Journal" })).toContainText("Nothing recorded yet.");

  const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  const record = async (title: string, type: RegExp, date: string, space = false) => {
    await page.goto("/journal/new");
    await page.getByRole("radio", { name: type }).check({ force: true });
    await page.getByLabel("Title").fill(title);
    await page.getByLabel("Date").fill(date);
    if (space) await page.getByLabel("Learning Space").selectOption({ label: "Languages" });
    await page.getByRole("button", { name: "Save entry" }).click();
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  };
  await record("Amharic vocabulary", /^Studied/, day(-1), true);
  await record("Grammar video", /^Watched/, day(-1));
  await record("Old lecture", /^Attended/, day(-20));

  await page.goto("/journal");
  // Two days, newest first; both of yesterday's entries under one heading.
  const yesterday = page.getByRole("region", { name: "Yesterday" });
  await expect(yesterday.getByRole("listitem")).toHaveCount(2);
  await expect(page.getByRole("heading", { level: 2 })).toHaveCount(2);

  // Filter: only "Watched".
  await page.getByText("Filter entries").click();
  await page.getByLabel("What you did").selectOption({ label: "Watched" });
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page).toHaveURL(/type=WATCHED/);
  await expect(page.getByRole("link", { name: "Grammar video" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Amharic vocabulary" })).toHaveCount(0);
  await expectNoViolations(page);

  // A date range that matches nothing says so.
  await page.goto(`/journal?from=${day(-5)}&to=${day(-3)}`);
  await expect(page.getByText("No entries match these filters.")).toBeVisible();
  await page.getByRole("link", { name: "Clear filters" }).first().click();
  await expect(page.getByRole("link", { name: "Old lecture" })).toBeVisible();

  // The space page lists its entries and links to the filtered Journal.
  await page.goto("/learn");
  await page.getByRole("link", { name: "Languages" }).first().click();
  const card = page.getByRole("region", { name: "Journal" });
  await expect(card.getByRole("link", { name: "Amharic vocabulary" })).toBeVisible();
  await expect(card.getByRole("link", { name: "Grammar video" })).toHaveCount(0);
  await card.getByRole("link", { name: "See all" }).click();
  await expect(page).toHaveURL(/space=/);
  await expect(page.getByRole("link", { name: "Amharic vocabulary" })).toBeVisible();

  // The dashboard's Recent activity card.
  await page.goto("/dashboard");
  const recent = page.getByRole("region", { name: "Recent activity" });
  await expect(recent.getByRole("link", { name: "Amharic vocabulary" })).toBeVisible();
  await expect(recent.getByRole("link", { name: "Old lecture" })).toBeVisible();
});

test("each topic has a history: understanding over time, entries, confusions and Library entries", async ({ page }) => {
  await signUp(page, "Topic Tester");
  await page.goto("/journal/topics");
  await expect(page.getByRole("link", { name: "Topics", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByText("No topics yet.")).toBeVisible();

  await page.goto("/learn/new");
  await page.getByLabel("Name").fill("Physics");
  await page.getByRole("button", { name: "Create space" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Physics" })).toBeVisible();
  const topics = page.getByRole("region", { name: "Topics" });
  await topics.getByLabel("Topic", { exact: true }).fill("Kinematics");
  await page.getByRole("button", { name: "Add topic" }).click();
  await expect(page.getByText("Topic added.")).toBeVisible();
  await topics.getByLabel("Topic", { exact: true }).fill("Projectiles");
  await page.getByLabel("Goes under").selectOption({ label: "Kinematics" });
  await page.getByRole("button", { name: "Add topic" }).click();
  await expect(page.getByRole("list", { name: "Subtopics of Kinematics" })).toBeVisible();
  await topics.getByLabel("Topic", { exact: true }).fill("Dynamics");
  await page.getByLabel("Goes under").selectOption({ label: "Nothing (a main topic)" });
  await page.getByRole("button", { name: "Add topic" }).click();
  await expect(page.getByRole("link", { name: "History of Dynamics" })).toBeVisible();

  // An entry about the subtopic, which also moves the main topic's level.
  await page.goto("/journal/new");
  await page.getByLabel("Title").fill("Projectile problems");
  await page.getByRole("checkbox", { name: "Kinematics", exact: true }).check();
  await page.getByLabel("Understanding now for Kinematics", { exact: true }).selectOption({ label: "Studying" });
  await page.getByRole("checkbox", { name: "Kinematics › Projectiles" }).check();
  await page.getByLabel("What confused me").fill("Why the horizontal speed stays the same.");
  await page.getByRole("button", { name: "Save entry" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Projectile problems" })).toBeVisible();

  // From the entry's topic list to the topic history.
  await page.getByRole("link", { name: "Kinematics", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Kinematics" })).toBeVisible();
  const over = page.getByRole("region", { name: "Understanding over time" });
  await expect(over.getByRole("listitem")).toHaveCount(2);
  await expect(over.getByRole("link", { name: "Projectile problems" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Journal entries" }).getByRole("link", { name: "Projectile problems" })).toBeVisible();
  await expect(page.getByRole("region", { name: "What confused you" })).toContainText("Why the horizontal speed stays the same.");
  await expect(page.getByRole("region", { name: "Subtopics" }).getByRole("link", { name: "Projectiles" })).toBeVisible();
  await expectNoViolations(page);

  // The Topics tab lists both, with counts; the outline links to the history.
  await page.goto("/journal/topics");
  await expect(page.getByText("1 entry · last")).toHaveCount(2);
  // Each subtopic sits under its own main topic.
  const physics = page.getByRole("region", { name: "Physics" });
  await expect(physics.getByRole("link")).toHaveText(["Physics", "Kinematics", "Projectiles", "Dynamics"]);
  await page.goto("/learn");
  await page.getByRole("link", { name: "Physics" }).first().click();
  await page.getByRole("link", { name: "History of Projectiles" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Projectiles" })).toBeVisible();
  await expect(page.getByText("Subtopic of")).toBeVisible();
});

test("a note written from an entry is Markdown, attached to the entry, and shows raw HTML as text", async ({ page }) => {
  await signUp(page, "Notes Tester");
  await page.goto("/journal/new");
  await page.getByLabel("Title").fill("Recursion lecture");
  await page.getByRole("button", { name: "Save entry" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Recursion lecture" })).toBeVisible();
  const entryUrl = page.url();

  await page.getByRole("link", { name: "Write a note" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Write a note" })).toBeVisible();
  await page.getByLabel("Title").fill("Recursion summary");
  const md = "# Base case\n\nAlways **stop** at n = 0.\n\n- factorial\n- fibonacci\n\nሰላም ዓለም፡ ትምህርት።\n\n<script>window.hacked = true</script>";
  await page.getByRole("textbox", { name: "Note" }).fill(md);
  await page.getByRole("button", { name: "Preview" }).click();
  const preview = page.getByRole("region", { name: "Preview of the note" });
  await expect(preview.getByRole("heading", { name: "Base case" })).toBeVisible();
  await expect(preview.locator("strong")).toHaveText("stop");
  await expect(preview.getByText("<script>window.hacked = true</script>")).toBeVisible();
  await expectNoViolations(page);
  await page.getByRole("button", { name: "Write" }).click();
  await page.getByRole("button", { name: "Save to Library" }).click();

  // Back on the entry, with the note attached.
  await expect(page).toHaveURL(entryUrl);
  await page.getByRole("link", { name: "Recursion summary" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Recursion summary" })).toBeVisible();
  const noteCard = page.getByRole("region", { name: "Note" });
  await expect(noteCard.getByRole("heading", { level: 4, name: "Base case" })).toBeVisible();
  await expect(noteCard.getByRole("listitem")).toHaveText(["factorial", "fibonacci"]);
  await expect(noteCard.getByText("ሰላም ዓለም፡ ትምህርት።")).toBeVisible();
  await expect(noteCard.getByText("<script>window.hacked = true</script>")).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { hacked?: boolean }).hacked)).toBeUndefined();
  await expect(page.getByRole("region", { name: "Journal entries" }).getByRole("link", { name: "Recursion lecture" })).toBeVisible();
  await expectNoViolations(page);

  // Editing shows the Markdown as typed.
  await page.getByRole("link", { name: "Edit" }).click();
  await expect(page.getByRole("textbox", { name: "Note" })).toHaveValue(md);

  // Someone else's entry can't be written to.
  await page.goto("/library/new?type=NOTE&activity=notanentry");
  await expect(page.getByRole("heading", { name: /not found/i })).toBeVisible();
});

test("search finds entries, notes and topics by the start of a word, in English and Amharic", async ({ page }) => {
  await signUp(page, "Search Tester");
  await page.goto("/learn/new");
  await page.getByLabel("Name").fill("Algorithms");
  await page.getByRole("button", { name: "Create space" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Algorithms" })).toBeVisible();
  await page.getByRole("region", { name: "Topics" }).getByLabel("Topic", { exact: true }).fill("Recursion");
  await page.getByRole("button", { name: "Add topic" }).click();
  await expect(page.getByText("Topic added.")).toBeVisible();

  await page.goto("/journal/new");
  await page.getByRole("radio", { name: /Practiced/ }).check({ force: true });
  await page.getByLabel("Title").fill("Sorting practice");
  await page.getByLabel("What confused me").fill("Why recursion overflows the stack.");
  await page.getByRole("button", { name: "Save entry" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Sorting practice" })).toBeVisible();

  await page.goto("/journal/new");
  await page.getByLabel("Title").fill("የአማርኛ ማስታወሻ");
  await page.getByLabel("What I learned").fill("ዛሬ፡ስለ፡ተደጋጋሚነት፡ተማርኩ።");
  await page.getByRole("button", { name: "Save entry" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "የአማርኛ ማስታወሻ" })).toBeVisible();

  await page.goto("/library/new?type=NOTE");
  await page.getByRole("radio", { name: "Note" }).check({ force: true });
  await page.getByLabel("Title").fill("Call stacks");
  await page.getByRole("textbox", { name: "Note" }).fill("Each recursive call gets its own **frame**.");
  await page.getByRole("button", { name: "Save to Library" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Call stacks" })).toBeVisible();

  // The Search tab.
  await page.goto("/journal");
  await page.getByRole("link", { name: "Search" }).click();
  await expect(page.getByText("Type a word above to search")).toBeVisible();
  await page.getByLabel("Search for").fill("recur");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page).toHaveURL(/\/journal\/search\?q=recur/);
  await expect(page.getByRole("status")).toHaveText(/3 results for "recur"/);
  const entries = page.getByRole("region", { name: /Journal entries/ });
  await expect(entries.getByRole("link", { name: "Sorting practice" })).toBeVisible();
  await expect(entries.getByText("What confused me:")).toBeVisible();
  await expect(entries.locator("mark")).toHaveText("recursion");
  await expect(page.getByRole("region", { name: /Library/ }).getByRole("link", { name: "Call stacks" })).toBeVisible();
  await expect(page.getByRole("region", { name: /Topics/ }).getByRole("link", { name: "Recursion" })).toBeVisible();
  await expectNoViolations(page);

  // Amharic, by the start of a word separated with ፡.
  await page.getByLabel("Search for").fill("ተደጋ");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByRole("link", { name: "የአማርኛ ማስታወሻ" })).toBeVisible();
  await expect(page.locator("mark")).toHaveText("ተደጋጋሚነት");

  // Filters narrow journal entries and keep the words.
  await page.getByLabel("Search for").fill("recursion");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.getByText("Filter entries").click();
  await page.getByLabel("What you did").selectOption({ label: "Studied" });
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page).toHaveURL(/q=recursion/);
  await expect(page.getByText('Nothing matches "recursion" with these filters.')).toBeVisible();
  await page.getByRole("link", { name: "Search without filters" }).click();
  await expect(page.getByRole("link", { name: "Sorting practice" })).toBeVisible();
});

test("questions can be resolved and reopened, topics that need practice are listed, and entries can be continued", async ({ page }) => {
  await signUp(page, "Questions Tester");
  await page.goto("/learn/new");
  await page.getByLabel("Name").fill("Data Structures");
  await page.getByRole("button", { name: "Create space" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Data Structures" })).toBeVisible();
  await page.getByRole("region", { name: "Topics" }).getByLabel("Topic", { exact: true }).fill("Heaps");
  await page.getByRole("button", { name: "Add topic" }).click();
  await expect(page.getByText("Topic added.")).toBeVisible();
  await page.getByLabel("Understanding of Heaps").selectOption("NEEDS_REVIEW");
  await page.getByRole("button", { name: "Set understanding of Heaps" }).click();
  await expect(page.getByLabel("Understanding of Heaps")).toHaveValue("NEEDS_REVIEW");

  // An entry with a question and next steps.
  await page.getByRole("link", { name: "Record learning", exact: true }).first().click();
  await page.getByLabel("Title").fill("Heaps lecture");
  await page.getByRole("checkbox", { name: "Heaps" }).check();
  await page.getByLabel("What confused me").fill("Why is building a heap O(n)?");
  await page.getByLabel("What's next").fill("Do exercises 1 to 5.");
  await page.getByRole("button", { name: "Save entry" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Heaps lecture" })).toBeVisible();
  await expect(page.getByText("Open question")).toBeVisible();
  const entryUrl = page.url();

  // Questions tab: open, then resolved with an answer, then reopened.
  await page.goto("/journal/questions");
  await expect(page.getByRole("link", { name: "Open (1)" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByText("Why is building a heap O(n)?")).toBeVisible();
  await expectNoViolations(page);
  await page.getByText("Mark resolved").click();
  await page.getByLabel("What you found out").fill("Most nodes are near the bottom, so sift-down is cheap.");
  await page.getByRole("button", { name: "Save as resolved" }).click();
  await expect(page.getByText(/No open questions/)).toBeVisible();
  await page.getByRole("link", { name: "Resolved (1)" }).click();
  await expect(page.getByText("Most nodes are near the bottom, so sift-down is cheap.")).toBeVisible();
  await expect(page.getByText(/^Resolved \w{3}, /)).toBeVisible();
  await expectNoViolations(page);
  await page.getByRole("button", { name: /Reopen/ }).click();
  await expect(page.getByText("Nothing resolved yet.")).toBeVisible();

  // Needs practice on the Topics tab, with a shortcut to record practice.
  await page.goto("/journal/topics");
  const practice = page.getByRole("region", { name: "Needs practice" });
  await expect(practice.getByRole("link", { name: "Heaps", exact: true })).toBeVisible();
  await expect(practice.getByText(/You marked it Needs review/)).toBeVisible();
  await practice.getByRole("link", { name: "Record practice for Heaps" }).click();
  await expect(page.getByRole("radio", { name: /Practiced/ })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: "Heaps" })).toBeChecked();

  // Continue learning on the dashboard, then Continue.
  await page.goto("/dashboard");
  const cont = page.getByRole("region", { name: "Continue learning" });
  await expect(cont.getByRole("link", { name: "Heaps lecture", exact: true })).toBeVisible();
  await expect(cont.getByText(/Do exercises 1 to 5\./)).toBeVisible();
  await cont.getByRole("link", { name: "Continue Heaps lecture" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Continue learning" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Where you left off" }).getByText("Do exercises 1 to 5.")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Heaps" })).toBeChecked();
  await expectNoViolations(page);
  await page.getByRole("radio", { name: /Practiced/ }).check({ force: true });
  await page.getByLabel("Title").fill("Heap exercises");
  await page.getByRole("button", { name: "Save entry" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Heap exercises" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Heaps lecture", exact: true })).toBeVisible();
  await page.goto(entryUrl);
  await expect(page.getByText("Continued in")).toBeVisible();
  await expect(page.getByRole("link", { name: "Heap exercises", exact: true })).toBeVisible();
  await page.goto("/dashboard");
  await expect(page.getByRole("region", { name: "Continue learning" }).getByText(/it waits here until you continue it/)).toBeVisible();
});
