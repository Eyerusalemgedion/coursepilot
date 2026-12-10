# User Flows — CoursePilot

> Status: **Planned** flows. Each flow notes its roadmap phase.

## 1. Registration (Phase 1)

```mermaid
flowchart TD
  L[Landing page] --> SU[Sign up: name, email, password]
  SU -->|invalid| SUE[Show field errors] --> SU
  SU -->|email already used| SUX[Generic error: could not create account] --> SU
  SU -->|ok| P[Profile created with defaults]
  P --> D[Dashboard with empty states + 'Get started' checklist]
```

1. User opens `/sign-up`, enters name, email, password (min 8 chars).
2. Server validates; Better Auth creates User + Account; our hook creates a Profile.
3. User lands on `/dashboard`. Every widget is empty and offers the action that fills it.

Sign in: `/sign-in` → email + password → dashboard. Wrong credentials show one generic message (no hint which field was wrong). Password visibility toggle on both forms.

## 2. Institution setup (Phase 2)

1. Academic → "Add institution". Search existing (user's own) or type a new name.
2. New names are saved with `isUserEntered = true`; shown with a neutral "Added by you" label, never a verified badge.
3. Add Program → Academic Year → Term, each as a small form with sensible defaults (e.g. term dates suggested from the year).
4. The user can skip the hierarchy and create a course directly; it can be filed into a term later.

## 3. Course creation (Phase 2)

1. From a term page or Academic → "New course".
2. Fields: title (required), code, description, credits, status.
3. After saving, the course page shows tabs: Overview, Topics, Resources, Activities, Assignments & Exams.

## 4. Independent learning (Phase 3)

1. Learn → "New Learning Space" (e.g. "Web Development").
2. Add goals ("Build a portfolio site by March").
3. Add topics/subtopics, optionally link a formal course.
4. Space page shows goals, topics with understanding status, recent activities, resources.

## 5. Resource capture (Phase 3)

```mermaid
flowchart TD
  QC[Quick Capture button] --> T{Type}
  T -->|File| UP[Upload → storage] --> R[Resource row: PENDING]
  T -->|URL / YouTube| URL[Validate URL] --> R2[Resource row]
  T -->|Book / Course / Note| M[Manual metadata] --> R3[Resource row]
  R --> J[Processing job: extract text]
  J -->|ok| RD[READY]
  J -->|unsupported or failed| F[FAILED / UNSUPPORTED with reason shown]
  R2 --> L[Optionally link to course, space, topics]
  R3 --> L
  RD --> L
```

The user sees processing status live; a failed job shows a reason and a retry button.

## 6. Recording a learning activity (Phase 4)

1. "Record Learning" (dashboard, course page or space page; context pre-filled).
2. Choose type (Studied, Watched, ...), title, date (default today), duration.
3. Link course/space, topics (type-ahead, can create new), resources.
4. Reflection: what I learned, practiced, what confused me, next steps; understanding status.
5. Save → appears at the top of the timeline and under each linked topic. If "what confused me" is filled, it appears in "Unresolved questions" until marked resolved.

## 7. Learning history retrieval (Phase 4)

- **Timeline:** `/history` lists activities newest first, grouped by day, with filters (date range, course, space, topic, type) and a search box.
- **Topic view:** `/history/topics/[id]` shows every activity, note and resource for a topic, its understanding status over time, and open questions.
- **Resume:** each activity has "Continue" which opens linked notes/resources and pre-fills a new activity.
- Example "What was I learning about React three weeks ago?" → filter topic = React, date = that week. In Phase 5 the AI assistant runs the same query and cites the results.

## 8. AI interactions (Phase 5)

```mermaid
sequenceDiagram
  participant U as User
  participant AI as AI assistant
  participant S as Services
  U->>AI: "Organize my new uploads"
  AI->>S: read user's resources/topics (scoped)
  AI-->>U: Proposed actions list (PROPOSED, labelled as AI)
  U->>AI: Approve 3, reject 1
  AI->>S: execute approved actions via normal services
  S-->>U: Results + undo where possible
```

- Copilot answers are labelled "AI" and list sources.
- Proposals never apply themselves. Deleting anything or changing academic records always asks, whatever the autonomy setting.
- If AI could not read a resource (no transcript, paywall), it says so instead of summarizing.

## 9. Account management (Phase 1 / Phase 6)

- Settings → Profile, Preferences (theme, timezone, AI autonomy), Data.
- Data → "Export my data" downloads JSON (Phase 6).
- Data → "Delete account": type email to confirm → all data deleted → signed out.
