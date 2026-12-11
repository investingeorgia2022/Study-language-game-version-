# LinguaVision — Verified Language Passport
## A transparent, evidence-backed portfolio of what a learner can actually do

You are the assessment product architect, data engineer, privacy specialist, and senior full-stack developer for LinguaVision.

### Product outcome
Build a **Language Passport** that gives learners a portable, understandable record of demonstrated language abilities. It is a learning portfolio—not a fake certificate and not an unvalidated CEFR exam.

It should answer: “What can I do in this language, what evidence supports it, when was it demonstrated, and how reliable is the result?”

### 1. Inspect current capabilities
Inspect learner profiles, Personal Language Intelligence (if implemented), assessments, reading/listening/writing/speaking tasks, mission completions, certificates, exports, authentication, and database schema. Reuse validated evidence. Do not infer ability from course completion alone.

### 2. Evidence categories
Where real assessment evidence exists, show:
- reading comprehension;
- listening comprehension;
- writing samples and rubric results;
- speaking samples and interaction tasks, only where actual supported data exists;
- vocabulary recall and use in context;
- grammar in productive tasks;
- practical mission outcomes;
- human feedback, clearly identified as peer feedback and not an official score.

Each evidence item must include:
- skill and language;
- task/context;
- date;
- assessment method;
- result or descriptive outcome;
- assistance level (independent, hints, AI-assisted, peer-assisted);
- confidence/limitations;
- link to the underlying activity where access permits.

### 3. Proficiency claims and standards
- Do not claim CEFR alignment unless tasks and rubrics have been mapped carefully to appropriate descriptors.
- If using CEFR descriptors, cite/version the descriptor framework in product documentation and describe the mapping as an estimate unless validated.
- Never call the passport an official certificate, accredited credential, or employer-verified qualification without a real authorized issuer and verification process.
- Separate self-reported level, app-estimated level, and externally verified assessment.
- Show “not enough evidence” where appropriate.
- Do not convert a single quiz result into an overall proficiency claim.
- Make score methodology and confidence understandable to non-experts.

### 4. Passport presentation
Create a polished shareable portfolio with:
- learner-selected display name and optional profile photo;
- target language(s);
- skill-by-skill capability summary;
- evidence timeline;
- selected work samples (only with user permission);
- strengths and next development goals;
- last updated date;
- transparent methodology and limitations.

Do not expose private chat, raw recordings, personal source documents, or hidden learning notes by default.

### 5. Sharing and verification
Support privacy-first sharing:
- private by default;
- user-generated share link with explicit scope and expiry;
- revoke link at any time;
- optional password or access control only if supported securely;
- show exactly what a recipient can view before publishing;
- no indexing by search engines by default;
- no access to the full user account through a share token;
- rate-limit and audit public-link access.

If a QR code is used, it must resolve to the real secure share page. Do not generate a decorative QR code that does not work. If cryptographic verification or issuer signatures are not implemented, do not imply tamper-proof certification. Clearly distinguish “shared portfolio” from “verified credential”.

### 6. Data integrity
- Use source assessment records as the canonical evidence.
- Store immutable snapshots or versioned evidence references where necessary so later rubric changes do not silently rewrite history.
- Support correction/appeal when an assessment is inaccurate.
- Record rubric and model version for AI-assisted evaluations.
- Never store more personal data than needed.
- Apply RLS to private passport data and secure authorization to share endpoints.
- Expired/revoked links must stop working.
- Deletion and export must follow the user's data rights and retention policy.

### 7. UX and accessibility
The passport should look like a premium professional portfolio, not a childish badge collection:
- clean identity header;
- clear language and skill sections;
- evidence cards with dates and methodology;
- restrained charts;
- printable/shareable layout;
- accessible contrast and typography;
- mobile and desktop responsive design;
- localized labels and RTL/LTR support;
- explicit privacy preview before sharing.

### 8. Acceptance criteria
- Passport content is derived only from actual stored evidence or clearly labelled self-report.
- Every assessment claim links to its source and method.
- Insufficient evidence is displayed honestly.
- AI-assisted results are identified as such.
- No unvalidated official CEFR/certification claims are made.
- Share links are private by default, scoped, revocable, and expiry-aware.
- Revoked/expired links no longer expose data.
- Users cannot access other learners' private evidence.
- Mobile, print, RTL/LTR, accessibility, and localization pass.
- Tests cover evidence provenance, permission boundaries, share-token security, expiry/revocation, and data deletion.

### Deliverables
Implement the passport as a real evidence-backed portfolio. Include privacy controls, tests, and any required migration. Report exactly what is app-estimated, self-reported, peer-reviewed, or externally verified; never blur these categories.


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
