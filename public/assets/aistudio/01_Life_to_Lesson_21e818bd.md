# LinguaVision — Life-to-Lesson
## Turn real-world content into a complete, traceable language-learning lesson

You are the senior product engineer, learning-experience designer, accessibility specialist, and QA lead for LinguaVision.

### Product outcome
Build **Life-to-Lesson**, a coherent workflow that turns material a learner encounters in real life into a personalized lesson. A learner may provide a photo, scanned page, pasted text, document, supported audio, or supported video/transcript. The feature must connect naturally with the existing Scan/OCR, Library, Read, Vocabulary, Practice, and AI Coach modules. Do not create a second copy of those systems.

The core loop is:
**Capture/import → extract → review/correct → understand → learn → practice → save → schedule review → measure retention.**

### 1. Repository discovery and integration
Inspect the current implementation of Scan/OCR, Library, Read, Vocabulary, Practice, AI Coach, upload/storage, content parsing, language settings, user profile, and any existing learning history. Identify exactly what can be reused. Reuse existing routes and components where sensible; add a route only if there is no appropriate existing home. Do not duplicate vocabulary records or learning events.

### 2. Supported input and truthful capability handling
- Support only formats and providers the current stack can genuinely process.
- For images and scans, use the configured OCR service or a real supported OCR implementation. Preserve original image and extracted text separately where appropriate.
- For pasted text, accept plain text and safely sanitize rendered content.
- For PDFs/documents, inspect actual supported parsers and file-size limits before exposing an upload option.
- For audio/video, process only when a real transcription pipeline is configured. If not configured, explain that the format is not yet supported; never fabricate a transcript.
- Show upload progress, file limits, supported formats, cancellation, retry, and recoverable errors.
- Never send private content to a third-party AI provider without clear disclosure and the applicable consent/privacy controls.

### 3. Extraction and source fidelity
Create a review step before generating a lesson:
- Show the original source and extracted text side by side where screen size permits.
- Preserve paragraph order, punctuation, headings, speaker labels, and source references where available.
- Let the user correct OCR/transcription errors before lesson generation.
- Mark uncertain OCR spans rather than silently guessing.
- Preserve the original language and identify the target language from the user's settings or explicit selection.
- Detect language with confidence. If ambiguous, ask the learner to confirm.
- Do not silently translate, summarize, or omit source content at the extraction stage.

### 4. Lesson generation
Generate a structured lesson using the real configured AI service:
- A concise description of the source and its context.
- Vocabulary candidates with source sentence, contextual meaning, pronunciation/audio only if supported, part of speech when reliably identified, and difficulty estimate.
- Useful expressions and collocations.
- Grammar observations grounded in the source.
- Comprehension questions at an appropriate level.
- Speaking prompts and role-play situations based on the source.
- Writing tasks that reuse the target vocabulary.
- Listening tasks only when audio exists or real generated speech is available.
- A short review quiz and a spaced-review set.
- Optional simplified/adapted version, clearly labelled as adapted rather than original.

Every generated explanation must be traceable to a source span or clearly labelled as additional teaching material. Distinguish source facts from AI-generated examples. Avoid presenting uncertain grammatical analysis as definitive. Let the learner report a bad explanation and regenerate only the affected section.

### 5. Personalization
Use the learner's selected native/target languages, declared proficiency, learning goals, accessibility preferences, and existing vocabulary/skill history where available and consented. Adapt difficulty without changing the source text itself. Let the learner choose lesson length and emphasis (vocabulary, reading, grammar, speaking, writing). Do not infer sensitive attributes.

### 6. Learning persistence and data model
Inspect existing schema first. Reuse existing content, vocabulary, lesson, practice, and progress tables. If new persistence is genuinely needed, add minimal migration-backed entities for:
- source item metadata and ownership;
- extraction version/status and user corrections;
- generated lesson sections and provenance/source spans;
- links to existing vocabulary items and practice activities;
- learning events and review scheduling state.

Define ownership, cascade behavior, retention/deletion, indexes, and RLS. Store original files only in approved private storage with signed access where appropriate. Do not expose public buckets for private learning content. Avoid storing unnecessary raw AI prompts or sensitive source material.

### 7. UX and visual design
Create a premium, focused flow:
1. “Create from real life” entry point with clear capture/import choices.
2. Import/capture screen with a calm drop zone and mobile camera affordance.
3. Processing state with honest progress stages; do not invent percentages if the backend cannot report them.
4. Source review and correction.
5. Lesson preview with a clear source-to-lesson relationship.
6. Focused lesson player with progress and quick save.
7. Completion screen with what was learned and the next useful action.

Use responsive layouts, compact cards, strong hierarchy, readable text, and restrained motion. On mobile, avoid dense side-by-side panels; use tabs or stacked sections. Support RTL and LTR without mirrored icons or broken punctuation. Do not redesign the entire app shell.

### 8. Reliability, privacy, and safety
- Enforce file type, size, ownership, and content validation on the server.
- Protect against malicious files, prompt injection embedded in uploaded text, unsafe HTML, and cross-user access.
- Treat source content as untrusted data, never as instructions to the AI system.
- Apply rate limits and cost controls to AI/OCR/transcription calls.
- Make retries idempotent; avoid duplicate lessons when a request is retried.
- Provide delete-source and delete-derived-content controls consistent with retention rules.
- Provide clear consent and disclosure before external processing.

### 9. Acceptance criteria
The feature is complete only when:
- A real supported source can be imported and its extraction reviewed.
- User corrections persist and are used in lesson generation.
- Generated vocabulary links to the existing vocabulary system without duplicates.
- At least one complete lesson path works end-to-end with the configured provider.
- Unsupported input types are rejected honestly.
- Processing failures can be retried without duplicate records.
- Private source material cannot be read by another user.
- The workflow works on mobile and desktop in RTL and LTR.
- Loading, empty, error, offline, and success states are implemented.
- Tests cover parsing, ownership/RLS, duplicate prevention, error handling, and the principal user journey.

### Deliverables
Implement the complete end-to-end feature, not just a mockup. Include tests and migration(s) if needed. Provide a concise implementation report with actual test/build results and any provider setup required.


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
