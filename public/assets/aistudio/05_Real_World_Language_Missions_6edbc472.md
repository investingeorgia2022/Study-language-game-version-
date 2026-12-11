# LinguaVision — Real-World Language Missions
## Practice language through authentic, goal-oriented everyday scenarios

Act as a senior learning-game designer, language pedagogy specialist, full-stack engineer, and accessibility-focused UX designer.

### Product outcome
Build a mission system where learners practice useful language tasks in realistic situations. Missions should create transfer from study to real communication—not merely award points for tapping through quizzes.

Examples include ordering food, asking for directions, handling a hotel issue, making an appointment, participating in a job interview, shopping, or explaining an opinion.

### 1. Inspect and integrate
Inspect existing Missions, Courses, Practice, AI Coach, vocabulary, progress, rewards, user goals, and navigation. Reuse existing mission records, reward rules, and learning events. Do not create a parallel points economy or duplicate lesson engine.

### 2. Mission structure
Each mission should have:
- title and practical outcome;
- target language and suitable proficiency band;
- scenario/context and role;
- learning objectives;
- required language skills;
- estimated duration, labelled as an estimate;
- preparation vocabulary/expressions;
- one or more tasks;
- success criteria;
- hints and accessibility alternatives;
- completion evidence and optional reflection;
- follow-up practice.

Mission types may include:
- interactive dialogue/role-play;
- listening-and-response when genuine audio is available;
- reading a realistic notice/menu/message;
- writing a reply or request;
- multi-step scenario;
- optional real-world challenge that the learner self-reports.

Clearly distinguish simulated practice from a verified real-world task. Never claim a learner actually ordered food or attended an interview merely because they completed a simulation.

### 3. Scenario engine
Use structured scenario definitions rather than hard-coded one-off screens. Each step should define:
- context;
- learner action;
- expected communication intent;
- acceptable response patterns;
- feedback rubric;
- next-step logic;
- retry/hint behavior.

Allow multiple valid answers. Avoid brittle exact-string matching. If AI evaluates an answer, use a structured rubric and explain the feedback. If no AI provider is available, use only deterministic exercises that can be accurately evaluated.

### 4. Difficulty adaptation
Adjust:
- vocabulary complexity;
- sentence length;
- number of conversational turns;
- amount of scaffolding;
- speed/complexity of audio only when supported;
- ambiguity and real-world pressure.

Allow learners to choose a challenge level. Adapt based on demonstrated ability, not age, nationality, or assumptions. A learner should be able to retry without shame or losing earned progress unfairly.

### 5. Progression and rewards
- Reward learning effort and demonstrated mastery, not just time spent.
- Avoid manipulative streak pressure, punitive loss, or pay-to-win mechanics.
- Use existing reward balances and rules only.
- Make reward criteria transparent.
- Prevent duplicate reward claims and replay exploits server-side.
- Distinguish practice completion from demonstrated independent skill.
- Provide meaningful unlocks (new contexts, complexity, optional challenge paths) without locking essential learning behind payment.

### 6. Mission map and discovery
Create an elegant journey/map view only if it improves navigation. Group missions by practical domain (daily life, travel, work, study, social communication) and skill. Show locked/unlocked status with an explanation. Do not use a decorative world map that obscures the next action. The existing globe can be used as a subtle navigation motif, not as a performance-heavy background.

### 7. Personalization
Recommend missions using target language, goals, current skill evidence, saved vocabulary, and completed missions. Explain recommendations. Let users browse independently and dismiss suggestions. Do not assume a learner is travelling, employed, or in a particular country.

### 8. UX and visual design
Create a premium mission experience:
- mission discovery with clear purpose and level;
- concise mission briefing;
- immersive but restrained scenario workspace;
- clear turn-by-turn interaction;
- useful feedback and retry;
- completion summary with evidence and next step.

Use consistent iconography, readable typography, high-contrast states, reduced motion, and responsive layouts. On mobile, keep the active task dominant. Support RTL/LTR and mixed-script text.

### 9. Safety and integrity
- Avoid scenarios that solicit real personal details.
- Provide safe fictional alternatives for sensitive situations.
- Do not encourage users to approach strangers or enter unsafe places.
- Label AI-generated scenarios as practice content.
- Validate mission definitions and user submissions server-side.
- Secure reward issuance and progress writes.
- Do not expose hidden answer keys to the client if doing so undermines assessment integrity.

### 10. Acceptance criteria
- A learner can discover, start, complete, retry, and resume supported missions.
- Each mission has explicit objectives and success criteria.
- Multiple valid answers are handled fairly.
- Simulations are not represented as real-world achievements.
- Rewards cannot be duplicated or manipulated.
- Progress is linked to real learning evidence.
- Mission recommendations are explainable.
- Mobile, desktop, RTL/LTR, localization, and accessibility pass.
- Tests cover scenario branching, answer evaluation, reward idempotency, authorization, and progress integrity.

### Deliverables
Implement a reusable mission engine and a high-quality learner flow integrated with existing Missions and Practice. Report which mission types use deterministic evaluation versus configured AI, what is simulated, and the actual test/build results.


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
