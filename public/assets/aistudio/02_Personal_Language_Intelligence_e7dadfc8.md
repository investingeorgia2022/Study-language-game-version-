# LinguaVision — Personal Language Intelligence
## Evidence-based learner profile, skill map, and next-best learning action

Act as the product architect, learning-science engineer, data engineer, and senior frontend/backend developer for LinguaVision.

### Product outcome
Build a **Personal Language Intelligence** system that answers four questions accurately:
1. What can this learner currently do in the target language?
2. What evidence supports that estimate?
3. What is the learner most likely to benefit from next?
4. Is the learner retaining and transferring knowledge over time?

This is not a decorative dashboard and must never claim a precise proficiency level from weak evidence.

### 1. Discover and reuse
Inspect existing profile, onboarding, course/lesson completion, vocabulary, practice, reading, writing, speaking, listening, AI Coach, missions, analytics, and event tables. Reuse existing learning events and progress records. Map existing evidence before adding any new schema. Do not replace the current dashboard or progress model without a demonstrated need.

### 2. Skill model
Represent at least these dimensions separately:
- vocabulary recognition and active recall;
- grammar accuracy and productive grammar use;
- reading comprehension;
- listening comprehension;
- writing;
- speaking fluency/interaction;
- pronunciation/intelligibility, only if real audio analysis exists;
- pragmatic/functional communication, where assessed.

For each skill, retain:
- current estimate or band;
- confidence level;
- evidence count and evidence types;
- last assessed date;
- trend over time;
- strengths and gaps;
- next recommended activity.

Do not collapse all skills into a single misleading score. A composite summary may be shown only as a secondary indicator with a transparent explanation and confidence label.

### 3. Evidence and assessment integrity
- Separate exposure, practice completion, correctness, recall, and independent performance.
- A completed lesson is not proof of mastery.
- Give stronger weight to delayed recall and novel-context transfer than repeated identical drills.
- Track assessment conditions: hints, retries, time, difficulty, and whether AI assistance was used.
- Label self-reported levels separately from measured performance.
- Never claim CEFR certification or formal assessment unless a validated assessment method is actually integrated and authorized.
- Use confidence bands and “not enough evidence” states rather than inventing precision.
- Provide the learner with an understandable explanation of why a skill estimate changed.

### 4. Adaptive recommendation engine
Build a transparent next-best-action system that considers:
- learner's stated goal and available time;
- weak skills and prerequisite dependencies;
- forgetting risk and due reviews;
- recent errors and repeated error patterns;
- content interests and completed activities;
- variety and fatigue (avoid repeating the same activity endlessly);
- accessibility and device constraints.

Recommendations must be explainable: “Recommended because…” with one or two concrete reasons. Let users dismiss, snooze, or adjust recommendations. Do not use opaque high-stakes profiling or pressure tactics.

### 5. Memory and spaced repetition
Connect to the existing vocabulary/review scheduler if one exists. Use a well-defined scheduling algorithm with documented parameters and tests. Support:
- due today / overdue / upcoming;
- recognition versus active recall;
- confidence-based review;
- example sentences drawn from the learner's own saved content where available;
- rescheduling after incorrect or difficult responses;
- no duplicate review cards for the same underlying item.

Measure delayed retention at meaningful intervals (for example, 1, 7, and 30 days where enough data exists); do not report future retention before it is observed.

### 6. Learner-facing experience
Create a premium “My Language Intelligence” area:
- an at-a-glance skill map with accessible labels, not color alone;
- evidence-backed progress timeline;
- strengths and priority gaps;
- review queue;
- one primary “best next step” action;
- filters by skill, date, and learning context;
- transparent details behind each estimate;
- a way to correct inaccurate profile assumptions.

Mobile: prioritize one clear next action and compact skill summaries; deeper evidence can open in detail views. Desktop: use a balanced dashboard without excessive charts. Support RTL/LTR and localization.

### 7. Data architecture and privacy
Inspect current event schema and analytics before adding anything. Prefer append-only learning events plus derived, recalculable aggregates. If new tables are necessary, define learner ownership, event provenance, assessment metadata, timestamps, indexes, retention, and RLS. Do not store raw voice recordings or sensitive content just to compute progress. Avoid cross-user analytics exposure. Provide export/delete behavior consistent with app policy.

### 8. Quality and fairness
- Do not infer intelligence, disability, personality, or sensitive traits.
- Handle learners with little data fairly.
- Do not penalize a learner for skipping an activity or taking a break.
- Avoid false comparisons or leaderboards by default.
- Validate estimates across different scripts, languages, and RTL/LTR contexts.
- Make confidence and evidence visible.

### 9. Acceptance criteria
- Each skill estimate links to actual evidence.
- “Insufficient evidence” is shown when appropriate.
- Lesson completion alone cannot mark a skill mastered.
- Recommendations are explainable and dismissible.
- Delayed retention is only reported after real delayed attempts.
- Progress history is consistent and reproducible from events.
- Users cannot access another learner's evidence.
- The interface is accessible, responsive, localized, and RTL/LTR safe.
- Tests cover scoring, confidence, evidence provenance, scheduling, RLS, and recommendation edge cases.

### Deliverables
Implement the system end-to-end using existing services and schema where possible. Document the scoring/evidence model in plain language and provide real build/test results. Do not create fake analytics or placeholder proficiency scores.


## NON-NEGOTIABLE PROJECT RULES

You are working inside the existing LinguaVision application. This is an enhancement of a functioning product, NOT a greenfield rewrite.

1. Begin by inspecting the actual repository, package scripts, route definitions, shared components, design tokens, authentication, Supabase client/configuration, database schema and migrations, RLS policies, edge/server functions, storage, realtime subscriptions, and existing tests. Treat the repository as the source of truth. Do not assume a feature is absent merely because its implementation is not obvious.
2. Produce a short implementation map identifying reusable existing pages, services, tables, components, and integrations before changing code. Reuse and extend them. Do not create duplicate modules, duplicate tables, parallel state stores, or competing design systems.
3. Preserve all currently working functionality, routes, data, user accounts, translations, responsive behavior, RTL/LTR support, and existing visual identity. Do not remove, rename, or silently change existing routes, schema contracts, or user data.
4. Do not fabricate functionality, data, AI results, analytics, language proficiency, partner availability, verification, or successful operations. No fake buttons, placeholder success messages, hard-coded “live” metrics, mock users in production, simulated AI output presented as real, or silent fallback to demo data.
5. If an external service, API key, model, speech provider, OCR provider, or backend capability is unavailable, show a clear and recoverable unavailable/error state. Never pretend the operation succeeded. Keep secrets server-side; never expose service keys in browser code.
6. Use the existing stack and conventions. Do not replace the router, build system, UI framework, database provider, authentication, or state management unless a demonstrated blocker makes it essential and the owner explicitly approves it.
7. Database changes must be additive and migration-based. Include appropriate indexes, constraints, ownership checks, RLS policies, and rollback considerations. Never weaken RLS or rely only on client-side authorization. Validate authorization on the server for every protected operation.
8. Validate all inputs on both client and server. Handle loading, empty, success, partial-success, offline, timeout, permission-denied, rate-limit, and failure states. Avoid leaking personal data in logs.
9. Design mobile-first and test narrow screens, tablet, desktop, keyboard navigation, screen readers, reduced motion, touch targets, and both RTL and LTR. All visible strings must use the existing localization/i18n system; do not hard-code one language into shared UI.
10. Use accessible semantic controls, clear focus states, sufficient contrast, restrained animation, and consistent spacing/typography. The result must feel premium, calm, fast, coherent, and easy to understand—not cluttered or gamified by default.
11. Do not break existing data contracts. Add typed schemas, migrations, tests, and safe data backfills where required. Do not delete or rewrite user data during migrations.
12. Do not claim completion until you have run the relevant build, lint, type-check, and tests available in the repository. Report the exact commands run and their actual results. If a command cannot run, state why.
13. Work in small, reviewable steps. First report findings and a concise plan. Then implement the requested feature end-to-end. Do not stop after producing a plan or a visual mockup.
14. Do not perform unrelated redesigns or opportunistic refactors. Keep scope focused on this prompt.
15. At the end, provide: files changed; routes/screens affected; database migrations and RLS changes; integrations and required environment variables; test/build results; known limitations; and manual QA steps. Distinguish implemented, partially implemented, and not implemented items.
