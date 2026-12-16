# AI Foundation (Phase 5) — Audit and Plan

> **Status: Approved 2026-12-14 with the owner's decisions in §7.** A1 and A2 built (§8, §9). Increments ship one small PR at a time, each reviewed and merged by the owner before the next starts. `DEVELOPMENT_ROADMAP.md` (section "Phase 5") stays the status list.
>
> _Audited against `main` @ `e6346a3` (after PR #44, Phase 4 complete)._

## 1. What Phase 5 adds, in one paragraph

Phases 1–4 let a student record their studies and their learning by hand. Phase 5 adds an assistant that **reads only the student's own records, on request, and never changes anything by itself**. It can summarize a Library item (quoting the text it used), suggest topics and links (which the student accepts or dismisses), and answer questions like "What did I learn about recursion last month?" with links to the journal entries and notes the answer came from. Everything AI writes is labelled "AI", every change it proposes waits for approval, and the whole app keeps working with AI switched off.

## 2. Audit: what already exists

| Need | Exists today | Gap |
|---|---|---|
| AI service | Designed only: ADR-008 (proposals, not writes), ADR-009 (provider-independent `AIService`), `SYSTEM_ARCHITECTURE.md` §7. No SDK installed, no AI env vars. | Service, adapter, config, usage log. |
| Labelling AI content | **Built**: `Origin` enum (`USER`/`AI`) on `AssessmentResult`, `Topic`, `LearningActivity` (always `USER` today). | Set `AI` where AI creates something; show an "AI" badge. |
| Approval of proposals | **Built for the Inbox**: `SuggestedAction` (ADR-025) with `PROPOSED`/`ACCEPTED`/`DISMISSED`, `proposedBy` (`rules@1`), accepted through the normal assignment/exam/task services. Comment says "made by rules now, later also by AI". | Only three kinds, only tied to announcements; no list of all pending suggestions; no executor for other kinds. |
| Autonomy setting | **Stored**: `Profile.aiAutonomy` (`SUGGEST_ONLY` default, `ASK_EACH_TIME`, `AUTO_LOW_RISK`), editable in Settings, not used. | Enforce it (§3, A3). |
| Text to work on | **Built**: Library `extractedText` for PDF/Word/text files (≤ 20,000 characters, read without AI, L5); Markdown notes (≤ 50,000, H4); journal entries with reflections (H1); topics; Inbox announcements. Photos and scans are stored but **not read** (need AI). Web links are **never fetched** (ADR-037). | Nothing new to store; AI reads what is already there. |
| Retrieval | **Built**: Postgres full-text search over journal, Library and topics, language-neutral, tested with Amharic (H5, ADR-041). | Reuse it as the assistant's search tool; no embeddings needed yet. |
| Privacy page | `src/lib/privacy.ts` says "No AI service receives your data today … you'll be told before it does." | Must be updated in the same PR that first sends data. |
| Dashboard | "Continue learning" and "Needs practice" (H6) already pick next steps from the student's own data, without AI. | 5.7 "AI recommendations" (§6, Q6). |

## 3. Scope and order (proposed)

| # | Item | Roadmap | Depends on | Size |
|---|---|---|---|---|
| A1 ✅ | **AI foundation, nothing visible yet but Settings.** `src/server/ai/`: an `AIService` interface (`generateText`, `generateStructured`, `runWithTools`) with an **Anthropic adapter** (official `@anthropic-ai/sdk`) and a **test adapter** that returns scripted replies, so tests and CI never call the network. Config from env: `AI_PROVIDER` (`anthropic` or `none`, default `none`), `ANTHROPIC_API_KEY`, `AI_MODEL` (default `claude-sonnet-5-5`), `AI_DAILY_LIMIT`, `AI_MONTHLY_BUDGET_USD`. Usage log table (`AIRequest`: user, feature, model, input/output/cached tokens, estimated cost, outcome, duration; never the content), with a "Your AI use" summary in Settings. Per-student daily request limit and app-wide monthly cost ceiling, enforced before sending. **AI on/off switch in Settings, off by default**, with a plain explanation of what is sent and to whom (Q2); `/privacy` and the landing page "How AI works" updated. Shared `<AIBadge>` and "AI is off / not configured" empty state. | 5.1 | — | M |
| A2 ✅ | **Summaries of Library items, on request.** "Summarize with AI" on a Library entry whose text CoursePilot has (uploaded file text, note, pasted text). Returns a short summary plus key points, **each key point with a quote that the server checks is really in the text**; points whose quote isn't found are dropped (same rule as ONB-5). Stored on the resource with `origin = AI`, labelled, with "Regenerate" and "Delete summary". Honest limits shown on screen: links ("CoursePilot doesn't open web pages, so it can't summarize this"), photos/scans until they can be read, and files longer than the 20,000 characters read ("Summary of the first part only"). A summary never changes topic understanding. | 5.2, LIB-6 | A1 | S |
| A3 | **One place to approve suggestions + autonomy.** Generalise `SuggestedAction` (not a second `AIAction` table, Q3): optional source (announcement, resource, space, conversation), new kinds `CREATE_TOPIC`, `LINK_RESOURCE_TOPIC`, `LINK_ACTIVITY_TOPIC`, `riskLevel`, `executedAt`, `error`. A **Suggestions** page listing everything pending across the app (Inbox suggestions included), with accept / edit / dismiss one by one or in a batch. An executor that runs each accepted kind **through the normal services**, so ownership checks still apply. Autonomy enforced (Q4). Tests: nothing executes before approval; AI can never create an `AssessmentResult`, delete anything or change academic records; prompt-injection text in a resource cannot create or run a suggestion. | 5.5, 5.6 | A1 | M |
| A4 | **Topic and link suggestions.** "Suggest topics" on a Learning Space or course (from its resources' text and existing topics) and on a Library item ("which of my topics is this about?"). Results become `PROPOSED` suggestions with a one-line reason and the quote they came from; accepted topics are created with `origin = AI` and shown with the AI badge until the student edits them. Duplicates of existing topics (same case-insensitive name) are never proposed. | 5.3 | A3 | S |
| A5 | **"Ask my history" assistant.** A chat page (`/assistant`, nav item "Assistant") that answers questions about the student's **own** records. The model gets read-only tools (search journal, Library and topics with the H5 search and the H2 filters; open one record) that always run as the signed-in student. Every answer lists its sources as links; the server keeps only citations to records the tools actually returned for that student, and says "I couldn't find this in your records" instead of guessing. Works in Amharic as in English (search is already language-neutral). Conversations are saved, belong to the student, can be deleted, and are removed with the account (`AIConversation`, `AIMessage`). The assistant can also *propose* suggestions (A3 kinds only); it never writes directly. Answers stream as they are written. | 5.4, AI-1, AI-5 | A1, A3 | L |
| A6 | **Dashboard "Next steps".** See Q6. | 5.7 | A5 | S |

Each increment: Prisma migration where needed, services with cross-user authorization tests, Zod-validated actions returning `{ ok, data | error, fieldErrors }`, pages with axe tests (light and dark), docs updated, own `feature/…` branch → PR into `main`, explained before the next starts.

**Deliberately not in Phase 5:** AI creating journal entries, results, grades, fees or courses (AI-3, AI-4); AI changing topic understanding (only the student does, ADR-039); fetching web pages; embeddings / pgvector (full-text search first, revisit if answers miss things); background AI jobs (everything runs when the student presses a button; the job runner, ADR-021, is still deferred); practice-question generation and "plan my week" (good follow-ups once A5 works); Inbox AI extraction (I5) and AI-assisted setup (O10), unless chosen in Q7.

## 4. How the AI part works (first cut; details in each PR)

- **Provider and models.** Anthropic's Claude through the official TypeScript SDK, behind `AIService` so feature code never imports the SDK (ADR-009). Current models and prices (per million tokens, input / output, checked 2026-12-14): **Claude Opus 5.5** `claude-opus-5-5` $4 / $20; **Claude Sonnet 5.5** `claude-sonnet-5-5` $2 / $10; **Claude Haiku 5.5** `claude-haiku-5-5` $0.10 / $0.50. One model for everything, set by `AI_MODEL`, **default Claude Sonnet 5.5** (§7, 5); `effort` set per feature (`low` for summaries and suggestions, `medium` for the assistant). The adapter checks `stop_reason` on every reply (a declined request is shown as "The AI declined this request", never as an empty success) and turns on the API's server-side fallback for declined requests.
- **Rough cost** (estimates, to be measured from the usage log in A1): summarizing a 5,000-word file ≈ 7,000 tokens in and ~800 out (thinking included) → about **$0.04 on Opus 5.5, $0.02 on Sonnet 5.5, $0.001 on Haiku 5.5**. An assistant question that searches twice ≈ 3–4× that. Two limits are checked before every request: a daily limit per student (`AI_DAILY_LIMIT`, default 50 requests) and a monthly cost ceiling for the whole app (`AI_MONTHLY_BUDGET_USD`, summed from the usage log's estimated cost); when either is reached, AI buttons say so plainly instead of failing. This keeps a bug or a loop from running up a bill. The Anthropic Console's own spend limit is a second safety net the owner sets there.
- **Structured output.** Summaries and suggestions ask for JSON matching a schema (the API's structured outputs), then the server validates it again with Zod and checks every quote against the source text. Anything that fails is dropped, not "fixed up".
- **What is sent.** Only the text a request needs: the one resource being summarized, or the records the assistant's search returned. Never the student's email, password, tokens, fee amounts or receipts. The student's display name is not sent. Inbox originals are sent only for Inbox features. Anthropic's commercial API terms say API data is not used to train models by default and is kept for a limited period ([API and data retention](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention)); A1 re-checks the current wording and puts it on `/privacy` in plain words.
- **Prompt injection.** Text from files, notes and announcements is untrusted: it goes into the request as clearly marked document content, never as instructions. The model has **no tool that writes**; the most it can do is propose a suggestion, which the executor re-validates (kind allowed, every ID belongs to the student, payload passes Zod) before anything happens, and which the student approves.
- **Data model (new).** `AIRequest` (usage log), `AIConversation` + `AIMessage` (A5; `citations` as a list of `{type, id}`), summary fields on `Resource` (`aiSummary`, `aiSummaryModel`, `aiSummaryAt`) or a small `ResourceSummary` table (decided in A2). `SuggestedAction` gains the fields in A3. `Profile` gains `aiEnabledAt` (null = off). Every table has `userId`; everything cascades on account deletion.
- **Testing.** All unit and integration tests use the test adapter (scripted replies, including malformed JSON, invented quotes, injected instructions and refusals). No test needs an API key, and CI never calls the API. A small `npm run ai:smoke` script lets the owner try the real API locally with their own key. Note: this cloud workspace cannot reach `api.anthropic.com` (network allow-list), so live calls are checked on the owner's machine.

## 5. Decisions to make (ADRs written when answered)

- **ADR-042 AI service, provider and configuration** (A1): one interface, Anthropic adapter, test adapter, env config, usage log, daily limit, off by default.
- **ADR-043 AI output is checked and labelled** (A2): quotes verified on the server, `origin = AI`, honest "couldn't read" states.
- **ADR-044 One suggestions table for rules and AI; autonomy rules** (A3): supersedes the `AIAction` table in ADR-008's design.
- **ADR-045 Assistant retrieval and citations** (A5): full-text search tools, read-only, citations limited to returned records.

## 6. Questions for the owner

1. **Order.** A1 → A6 as above, one PR each, waiting for your merge before the next? Recommended: **yes**. (A1 is groundwork; A2 is the first thing you can try.)

2. **AI switch.** Should AI be **off until each student turns it on** in Settings (after reading what gets sent to Anthropic), or on for everyone once a key is configured? Recommended: **off by default, the student turns it on**. It matches "you'll be told before it does" on `/privacy`, and it's the honest choice for notes people may consider private.

3. **One suggestions table.** The original design had a separate `AIAction` table; the Inbox later built `SuggestedAction` for the same job. Recommended: **extend `SuggestedAction` and drop the separate `AIAction` table**, so there is one Suggestions page for rules and AI and no data to move.

4. **Autonomy levels.** Settings already offers three choices. Recommended meaning:
   - *Suggest only* (default): AI proposes, you approve each one on the Suggestions page.
   - *Ask each time*: same, but the assistant shows the proposal in the chat with Accept / Dismiss right there.
   - *Auto for low-risk*: only **adding a link** (resource ↔ topic, entry ↔ topic) runs without asking, is listed under "Done by AI" with **Undo**. Creating topics, anything about courses, results, fees, deadlines, and every delete **always** ask, whatever the setting.
   OK, or would you rather remove "Auto for low-risk" for now?

5. **Model and cost.** Who pays and how much matters for a student project. Options for `AI_MODEL` (you can change it any time in `.env`):
   - **a. Claude Opus 5.5** ($4 / $20): the most capable, about $0.04 per summary.
   - **b. Claude Sonnet 5.5** ($2 / $10): about half the cost, strong for summaries and questions.
   - **c. Claude Haiku 5.5** ($0.10 / $0.50): far cheapest, about $0.001 per summary; may miss nuance in long or Amharic text.
   Recommended: **the setting defaults to Opus 5.5, and we measure real cost per feature in the usage log during A1–A2**, then you decide whether to switch. Also: do you already have an Anthropic Console account and API key? A key is needed to try it for real (each request is billed to that account); without one, everything is still built and tested with the test adapter.

6. **Dashboard "Next steps" (5.7).** Recommended: **computed from your data, not invented by AI**: the card combines what already exists (next deadline, Needs practice, open questions, Continue) into up to three steps with the reason for each. AI adds nothing there unless you press "Explain" (which goes through the assistant with citations). Alternative: an AI-written daily plan (costs a request each day, harder to keep honest).

7. **Other AI items waiting in other tracks.** Three earlier plans wait for AI: Inbox AI extraction and summaries (I5), reading photos and scans (Library and Telegram), AI-assisted setup from a course list photo (O10). Recommended: **finish A1–A6 first, then take them as their own small PRs**, in the order you pick then. They reuse A1–A3 unchanged.

## 7. Owner's decisions (2026-12-14)

The owner approved all seven recommendations, with these implementation preferences:

1. **Order:** A1 → A6, one PR at a time. Each waits for the owner's review and merge before the next starts. A1 starts only after this plan is merged.
2. **AI off by default:** each student turns it on in Settings after reading what is sent.
3. **Suggestions:** reuse and extend `SuggestedAction`; no separate `AIAction` table.
4. **Autonomy:** automatic actions are limited to reversible, low-risk **link additions**, each listed with Undo. Everything else always asks.
5. **Model:** **`claude-sonnet-5-5` is the default `AI_MODEL`** to control cost. Actual usage and quality are tracked (usage log from A1) before Opus is considered.
6. **Next steps:** data-driven, not AI-generated.
7. **Deferred until A1–A6 are complete:** Inbox AI extraction (I5), reading photos and scans, AI-assisted setup (O10).

Required from the first increment (A1), not added later: **spending limits** (per-student daily request limit and a monthly cost ceiling for the whole app, both enforced before a request is sent), **usage monitoring** (every request logged with tokens and estimated cost, visible to the student in Settings), **privacy disclosures** (`/privacy`, landing page and the Settings switch updated in the same PR that can first send data), and **ownership checks** on every AI service and tool, each with a cross-user authorization test.

How each increment is explained: every PR describes its architecture, the important code decisions and why, and **how to test the feature by hand**, before the next PR starts.

API key: the owner will confirm separately before live API testing. Development is not blocked on it; everything is built and tested with the scripted test adapter until then.

## 8. What A1 built (2026-12-14)

- **Where the code is:** `src/server/ai/` (types, Anthropic adapter, scripted adapter, prices, provider choice) and `src/modules/ai/` (the AI service `runAI`, Settings actions, the Settings card). Decision record: ADR-042.
- **Data:** `Profile.aiEnabledAt` (null = off) and the `AIRequest` usage log (migration `ai_foundation`, with a CHECK that counts are never negative). No content is stored.
- **Settings → AI:** "not set up on this server" / Off / On, the disclosure text before the button, Turn AI on/off, **Check AI** (one tiny request through the full path), **Your AI use** (today vs the daily limit, this month's requests, tokens and estimated cost, last 10 requests). A scripted server says "Test mode".
- **Privacy:** `/privacy#ai` section, a new "AI use" entry in what is stored, the landing page "How the AI works" updated, and the promise "AI is off until you turn it on".
- **Differences from the plan:** `runWithTools` (tool use for the assistant) is left for A5, where it is first needed; `AI_MONTHLY_BUDGET_USD` is required whenever `AI_PROVIDER=anthropic`, rather than having a default.
- **Not yet:** any AI feature beyond Check AI (A2 onward); live calls were not made from the cloud workspace (no network route to Anthropic) — the adapter is tested against a fake `fetch` that checks the exact request and answers like the API.

## 9. What A2 built (2026-12-14)

- **Where the code is:** `src/modules/summaries/` (what can be summarized, the request, the checks, the card), `src/lib/quotes.ts` (quote check), `src/components/ai-badge.tsx`. Decision record: ADR-043.
- **Data:** `ResourceSummary` (migration `resource_summaries`) and the `RESOURCE_SUMMARY` value of `AIFeature`. The plan said "stored on the resource"; it became its own table so AI text never mixes with the student's fields (ADR-043).
- **Library entry page:** an "AI summary" card when AI is set up on the server: "AI is off" with a link to Settings; "Summarize with AI"; the summary with the AI badge, model and date, each key point with the quote it rests on, how many points were dropped, "first part only" for long files, "out of date" when the text changed; Regenerate and Delete summary. Entries without text say why and send nothing.
- **Settings:** "Your AI use" names these requests "Library summary".
- **Not yet:** summaries of photos and scans (needs reading images, deferred until after A6, §7.7).

## 10. What A3 built (2026-12-14)

- **Where the code is:** `src/modules/suggestions/` (schema = the allow-list of AI kinds, service = propose / accept / batch / dismiss / undo / list, actions, page parts) and `src/app/(app)/suggestions/page.tsx`. Decision record: ADR-044.
- **Data:** migration `suggestions_generalised`: new kinds `CREATE_TOPIC`, `LINK_RESOURCE_TOPIC`, `LINK_ACTIVITY_TOPIC`; source columns `resourceId` / `learningSpaceId` / `courseId`; `riskLevel`, `autoRun`, `executedAt`, `undoneAt`, `error`; statuses `FAILED`, `UNDONE`; CHECKs that only links are `LOW` risk and only `LOW` risk can run automatically. No `AIAction` table.
- **Services reused:** `addTopic` (now takes `origin`), `linkResource` / `addLink` (now say which link they made), and new `addActivityTopic` / `removeActivityTopic` in the journal service.
- **Suggestions page** (`/suggestions`, nav item with the number waiting): Waiting for you (Inbox and AI suggestions; AI ones carry the AI badge, the reason and the quote), Accept selected / Dismiss selected, Done by AI with Undo, Couldn't be done, Recently decided.
- **Autonomy:** as decided in §7.4; *Ask each time* behaves like *Suggest only* until the assistant (A5) can show proposals in its replies.
- **Not yet:** nothing produces AI suggestions until A4 ("Suggest topics"); the page shows Inbox suggestions until then.

## 11. What A4 built (2026-12-14)

- **Where the code is:** `src/modules/topic-suggestions/` (prompts, request builders, checks, actions, the in-context card). Decision record: ADR-045.
- **Data:** `AIFeature` values `TOPIC_SUGGESTION` and `TOPIC_MATCH` (migration `ai_topic_features`). Results are A3 `SuggestedAction` rows with the space, course or Library entry as source; no new table.
- **Pages:** a "Topic suggestions" card on Learning Space and course pages, a "Matching topics" card on Library entries (both only when AI is set up on the server; "AI is off" with a link otherwise). Accept and Dismiss there return to the same page. The topic outline shows the AI label on topics added from a suggestion until they are renamed.
- **Also:** `/privacy` and the landing page now say what these requests send and that summaries and topic suggestions exist; the scripted provider answers topic and match requests with real quotes so development and e2e run the whole path without a key.
- **Not yet:** subtopic suggestions (topics are proposed at the top level); suggestions from journal entries' text.

## 12. What A5 built (2026-12-16)

- **Where the code is:** `src/modules/assistant/` (`schema.ts` citation check, `tools.ts` the four tools, `service.ts` the loop and conversations, `actions.ts`, `ask-form.tsx`); pages `/assistant` and `/assistant/[conversationId]`; nav item "Assistant". Tool support in `src/server/ai` (types, Anthropic adapter, scripted provider). Decision record: ADR-046.
- **Data:** `AIConversation` and `AIMessage` (questions and answers with their checked citations; a database check makes a question have no status and an answer have one), `SuggestedAction.aiMessageId` (set to null if the conversation is deleted, so decisions stay on the Suggestions page), `AIFeature` `ASSISTANT` (migration `ai_assistant`).
- **How a question is answered:** up to 4 rounds, each one `runAI` call (so each counts toward the daily limit and the monthly budget and is logged). Tools: `search` (H5 search, optional dates), `list_entries` (H2 filters by date and type), `open_record` (one entry, Library entry or topic in full), `suggest_topic_link` (an A3 proposal). Records reach the model as short refs (`J1`, `L1`, `T1`); only those can be opened, proposed or cited. Citations to anything else are removed; an answer left with none becomes "I couldn't find this in your records." Failures save nothing.
- **Changed from the plan:** answers are **not streamed**. Citations are checked on the whole answer before it is shown, so a streamed answer would show citations that are then removed. The button says "Searching your records…" while it works; a typical question takes two rounds. Streaming the final round with a check at the end is a possible follow-up.
- **Not yet:** searching inside Inbox announcements, courses or assignments (the tools cover the Journal, Library and topics, which is what H5 search covers); proposing new topics from the chat (only links); editing a question.

## 13. What A6 built (2026-12-16)

- **Where the code is:** `src/lib/next-steps.ts` (the rules, pure and unit-tested), `src/modules/next-steps/` (service that reads the existing services, and the card). Decision record: ADR-047. No migration, no AI request.
- **What it shows:** the dashboard's "Next steps" card (replacing the "AI recommendations" placeholder): up to three steps, at most one of each kind, in a fixed order: urgent deadline, topic to practise, open question, next step from the journal, goal due soon. Each has a reason built from the record's own dates and a link to act (open the course, record practice for the topic, open the entry, continue, open the space).
- **Not built:** the optional "Explain" button from Q6 (asking the assistant about a step). The owner chose data-driven Next steps; the Assistant page already answers such questions with citations, so it can be added later if wanted.
- **Phase 5 is complete** with A1–A6. Deferred until now and still open: Inbox AI (I5), reading photos and scans, AI-assisted setup (O10); projects and skills (H7) come after Phase 5.

## 14. Gemini as a second provider (2026-12-16)

The owner asked for a Gemini adapter as one separate PR, for a free first live test, with Anthropic kept fully working and the default provider unchanged. Decision record: ADR-048.

- **Where the code is:** `src/server/ai/gemini.ts` (adapter), `src/server/env.ts` (`AI_PROVIDER=gemini`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `availableAIProviders`, `aiConfig(choice)`), `src/server/ai/index.ts` (one runtime per provider), `src/modules/ai/service.ts` (`setAIProvider`, per-provider consent in `runAI`), Settings AI card, `src/lib/privacy.ts`, migration `ai_provider_choice` (`Profile.aiProvider`, `Profile.aiEnabledProvider`).
- **Google's terms, checked 2026-12-16** ([Gemini API Additional Terms](https://ai.google.dev/gemini-api/terms), last updated 2026-04-28):
  - **Free tier:** Google may use what is sent and answered to improve its products and machine-learning technologies (which can include training); human reviewers may read and annotate it after it is disconnected from the account. Google says: don't send sensitive, confidential or personal information.
  - **Paid tier:** not used to improve products; kept for a limited time (not stated) to detect misuse.
  - 18 or older; apps for users in the EEA, Switzerland or the UK must use the paid tier.
- **Rate limits:** per Google Cloud project, not per key; requests per minute, tokens per minute and requests per day (the daily count resets at midnight Pacific time). The free-tier numbers are shown only in [AI Studio](https://aistudio.google.com) and change ([Google: rate limits](https://ai.google.dev/gemini-api/docs/rate-limits)); going over returns 429, which CoursePilot shows as "AI is busy".
- **Prices** (paid, per million tokens, in/out): `gemini-3.1-flash-lite` $0.25/$1.50 (default, has a free tier), `gemini-3.5-flash` $1.50/$9, `gemini-2.5-flash` $0.30/$2.50, `gemini-2.5-flash-lite` $0.10/$0.40, `gemini-2.5-pro` $1.25/$10, `gemini-3.1-pro-preview` $2/$12. CoursePilot estimates at these prices even on the free tier.
- **What is safe to send on a free key:** only made-up content: invented course codes, notes written for the test, a test account. Not real notes, uploaded files, names, student numbers, grades or messages from classmates or teachers. `npm run ai:smoke` uses only `scripts/ai-smoke/fixtures.ts`.
- **How to test by hand:**
  1. In `.env` (never committed): `GEMINI_API_KEY=...` from AI Studio, and `AI_MONTHLY_BUDGET_USD=1`.
  2. `AI_SMOKE_PROVIDER=gemini npm run ai:smoke`: about 12 requests, prints pass/fail and the estimated cost. It does not touch the database.
  3. To try it in the app: `AI_PROVIDER=gemini` (or keep `anthropic` with both keys set and pick Gemini in Settings), sign in with a test account, Settings → AI → read the Gemini block → Turn AI on → Check AI. Then Summarize a made-up note.
- **What a pass means:** the connection, JSON replies, tool calls and error handling work with this provider today. It does not mean the AI is production-ready: answer quality across real material, free-tier limits under several students, monthly cost and the data terms for real users still need judging (Phase 6).

