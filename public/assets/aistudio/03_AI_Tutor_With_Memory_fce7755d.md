# LinguaVision — AI Tutor With Learning Memory
## A reliable, adaptive conversational tutor that helps learners become independent speakers

You are the lead AI product engineer, conversational UX designer, privacy engineer, and QA owner for LinguaVision.

### Product outcome
Upgrade or build the existing AI Coach into a persistent, personalized language tutor. It should remember relevant learning context with user control, teach through conversation and role-play, detect recurring errors carefully, and turn sessions into measurable follow-up practice.

The tutor must not be a generic chatbot wearing a language-learning label.

### 1. Inspect before implementation
Inspect existing AI Coach pages, server/edge functions, provider adapters, model configuration, prompt templates, streaming, conversation storage, user preferences, vocabulary, progress, and rate limits. Identify actual provider capabilities and reuse the current integration. Do not put API keys in client code or replace the existing provider without approval.

### 2. Tutor modes
Provide a clear set of modes, implemented only where supported:
- Free conversation;
- Guided conversation by level and topic;
- Role-play (travel, restaurant, work, interview, study, daily life);
- Vocabulary practice;
- Grammar coaching;
- Pronunciation practice only when real audio capture and analysis are available;
- Exam/interview preparation where content is clearly labelled practice, not an official result.

The learner can switch modes without losing the session context.

### 3. Pedagogy and adaptive conversation
- Ask one useful question at a time; do not overwhelm the learner.
- Adjust sentence length, vocabulary, speaking speed (if TTS supports it), and complexity to the learner's demonstrated level.
- Prefer meaningful conversation over constant interruption.
- Offer correction preferences: immediate, after the response, or only on request.
- When correcting, show: learner's original phrase, suggested correction, concise reason, and a natural alternative.
- Distinguish grammar error, vocabulary choice, spelling, register, and optional stylistic improvement.
- Do not mark valid dialectal or colloquial language as wrong without context.
- Encourage self-correction and gradual reduction of hints.
- Use the target language as much as appropriate, with optional native-language explanation.

### 4. Learning memory
Implement a structured, minimal memory model—not unlimited hidden chat history. Potential memory categories:
- chosen target/native language and self-reported level;
- learning goals and preferred topics;
- correction preference;
- vocabulary/grammar patterns the learner has explicitly saved or repeatedly demonstrated;
- recent session summaries and unresolved learning goals.

Requirements:
- Store only useful learning information; do not infer sensitive traits.
- Give the user a visible memory panel to inspect, edit, pause, and delete tutor-specific learning memories.
- Make it clear what is remembered and why.
- Do not claim to remember something unless it is actually persisted and retrieved.
- Separate user profile settings from inferred learning observations.
- Apply retention limits and deletion semantics.
- Do not expose one user's memory to another user or to unrelated AI requests.

### 5. Session lifecycle
A session should support:
1. Choose mode/topic/goal.
2. Start conversation with a clear prompt and expectations.
3. Stream responses where the provider supports it.
4. Recover gracefully from network interruptions.
5. Save the session and resume if supported.
6. End with a concise summary, key corrections, useful vocabulary, and one next action.
7. Create optional practice tasks and vocabulary entries with explicit user confirmation or clear controls.
8. Feed validated learning events into Personal Language Intelligence.

Never invent transcript segments, audio analysis, session duration, or tutor memory.

### 6. AI quality and grounding
- Use structured outputs/schema validation for tutor summaries, corrections, and extracted learning items.
- Treat user messages and imported content as untrusted input; resist prompt injection.
- Keep system instructions separate from user content.
- Use language-aware validation and avoid unsupported claims about grammar.
- When uncertain, say so and ask for context.
- Do not translate proper nouns or culturally specific expressions incorrectly.
- Avoid hallucinated citations or claims of dictionary authority.
- Add safety handling for abusive content, harassment, self-harm, sexual content involving minors, and other high-risk content according to the product's safety policy.
- Provide a report/feedback action for bad or harmful tutor responses.

### 7. Voice and speech
Only expose voice features if the existing provider and permissions support them:
- explicit microphone permission;
- clear recording/streaming indicator;
- start/stop controls;
- no background recording;
- transcript review and correction;
- audio retention disclosure and deletion;
- separate speech-to-text, text-to-speech, and pronunciation scoring capabilities.
Do not equate speech recognition confidence with pronunciation quality. If pronunciation scoring is not available, do not display a pronunciation score.

### 8. UX and visual quality
Design a calm, premium tutor workspace:
- conversation is the primary focus;
- learner level and session goal are visible but compact;
- corrections are visually distinct without shaming;
- vocabulary can be saved inline;
- clear controls for hints, translation, correction timing, and session end;
- responsive mobile chat and desktop split view where useful;
- keyboard and screen-reader support;
- RTL/LTR handling for mixed-language messages and punctuation;
- reduced-motion support.

Do not fill the screen with decorative AI avatars or excessive gradients. Preserve the LinguaVision design language.

### 9. Security, cost, and reliability
- Server-side provider calls only.
- Per-user quotas, rate limits, token/time limits, and abuse controls.
- Avoid sending unnecessary memory or personal data to the provider.
- Redact secrets and sensitive content from logs.
- Validate ownership for conversation/session reads and writes.
- Handle provider outage, timeout, invalid structured output, and quota exhaustion.
- Use idempotency for session summaries and generated practice.
- Provide clear fallback to text-only mode if voice is unavailable.

### 10. Acceptance criteria
- Tutor uses actual configured AI provider; no simulated responses.
- User-controlled learning memory persists and can be inspected/deleted.
- Correction preference is respected.
- A session can produce a grounded summary and optional follow-up practice.
- AI errors and provider outages are clearly surfaced.
- No cross-user conversation or memory access is possible.
- Voice claims match actual configured capabilities.
- RTL/LTR, mobile, accessibility, and localization pass QA.
- Tests cover memory isolation/deletion, prompt-injection resistance, schema validation, quotas, session recovery, and correction behavior.

### Deliverables
Implement the complete feature integrated with existing AI Coach and learning systems. Report provider/model configuration, required environment variables, privacy behavior, tests, and limitations. Never label a mock as AI functionality.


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
