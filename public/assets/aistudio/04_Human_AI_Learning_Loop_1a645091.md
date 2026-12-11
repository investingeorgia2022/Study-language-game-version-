# LinguaVision — Human + AI Learning Loop
## Turn Language Exchange into a safe, structured, measurable learning experience

You are the senior engineer and product designer responsible for LinguaVision's existing Language Exchange/Tandem experience.

### Product outcome
Connect AI preparation, real partner interaction, post-session feedback, and personalized practice into one coherent learning loop:
**Prepare with AI → meet a suitable partner → communicate → receive consent-based feedback → practice → demonstrate improvement.**

This feature must enhance the existing exchange product, not replace it with a new chat system.

### 1. Inspect existing implementation
Inspect exchange profiles, matching, messages, reviews, blocks, reports, realtime, notifications, availability, moderation, and migrations. Existing table names may include `exchange_profiles`, `exchange_matches`, `exchange_messages`, `exchange_reviews`, `exchange_blocks`, and `exchange_reports`; verify the actual schema and constraints rather than assuming. Reuse existing chat and match records.

### 2. Before-session preparation
Allow a matched pair to choose a mutually agreed topic and goal. Offer:
- topic suggestions based on both learners' selected interests and target languages;
- optional vocabulary preview;
- role-play preparation with AI;
- conversation starter questions;
- optional level-appropriate challenge;
- a shared session agenda.

Each participant must be able to opt out or choose another topic. Do not expose private learner notes or personal learning history to the partner.

### 3. Real partner interaction
- Keep existing chat, matching, blocking, reporting, and review behavior intact.
- Add a structured session plan and optional session status (planned, active, completed, cancelled) only if the existing product supports the workflow.
- Support text/voice/video only where real infrastructure exists. Do not add fake call buttons.
- Make availability, time zone, and session time clear. Do not claim a partner is online or available without real presence data.
- Provide clear controls to end, leave, block, or report.
- Prevent unsolicited contact where existing privacy settings prohibit it.

### 4. Consent-first AI assistance
AI must never secretly listen to, record, transcribe, or analyze a private conversation.
- Before any live or post-session AI processing, obtain explicit, informed consent from every participant whose voice or messages will be analyzed, as applicable.
- Show what will be processed, which provider receives it, whether content is stored, who can see results, and how long it is retained.
- If any participant declines, do not process their voice or private conversation. Offer a non-recording self-reflection workflow instead.
- Never make AI feedback visible to the partner unless the learner explicitly shares it.
- Never expose private messages to an AI provider without the required consent and policy basis.

### 5. Post-session feedback
When consent and actual source data exist, create:
- a concise summary of topics discussed;
- vocabulary the learner attempted or may want to retain;
- a small number of high-value corrections;
- examples of improved phrasing;
- suggested follow-up practice;
- self-reflection prompts.

Separate objective transcript-derived observations from AI interpretation. Show uncertainty where speech recognition or language analysis is uncertain. Do not penalize accent or dialect unfairly. Do not claim that AI can reliably assess every language pair if the configured model cannot.

### 6. Partner feedback and reputation
Use the existing review model. Keep feedback constructive and focused on respectful participation, reliability, and helpfulness. Avoid public ranking systems that encourage harassment or popularity contests. Prevent review abuse, retaliation, duplicate reviews, and reviews where no qualifying interaction occurred. Allow reporting and moderation according to existing policy.

### 7. Learning integration
With the learner's confirmation:
- save selected vocabulary to the existing vocabulary system;
- create targeted practice for recurring errors;
- add validated learning events to Personal Language Intelligence;
- schedule spaced review;
- show whether the learner later improved on the same skill in a new context.

Do not automatically copy private partner messages into the learner's public profile or learning materials.

### 8. UX
Create a polished flow:
- matched-partner preparation panel;
- shared topic/goal card;
- session workspace with clear privacy and consent controls;
- completion/reflection screen;
- private feedback report;
- follow-up practice entry point.

Keep the existing messaging interface familiar. Mobile-first, touch-friendly, keyboard accessible, localized, and RTL/LTR safe. Clearly distinguish shared content from private notes. No confusing privacy toggles or hidden recording states.

### 9. Security and moderation
- Enforce RLS and server-side authorization for profiles, matches, messages, sessions, reviews, blocks, and reports.
- A user may access only authorized matches and messages.
- Blocks must prevent further contact according to product rules.
- Rate-limit messaging and reporting abuse.
- Protect against spam, scams, harassment, impersonation, and malicious links.
- Validate all session participants server-side.
- Secure realtime channels; do not rely on UI hiding.
- Never weaken existing RLS policies to make a feature work.
- Add audit events for sensitive moderation/consent changes without logging message content unnecessarily.

### 10. Acceptance criteria
- Existing matching and chat still work.
- A pair can agree on a topic/goal and complete a session workflow.
- AI processing is disabled unless all required consent is present.
- A participant who declines can still use non-recording reflection.
- Private AI feedback is not shared without explicit action.
- Feedback and vocabulary are grounded in real available data.
- Blocking/reporting/review restrictions remain enforced.
- RLS and realtime isolation are tested.
- Mobile, desktop, RTL/LTR, and accessibility are verified.

### Deliverables
Implement end-to-end against the current exchange schema. Include migrations and RLS only where required. Report exactly which media modes are truly supported, consent behavior, moderation/security tests, and any external provider requirements.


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
