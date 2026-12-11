# LinguaVision — Supabase Staging Migration Readiness Report (`09`)

> **Strict Constraints & Status:** No SQL was executed, no connection to Supabase was made, Production was not touched, `src/**` was not modified, and existing migrations `0000`–`0014` were not modified. **This report does NOT claim Production readiness.** Live execution in an empty Supabase PostgreSQL 17 Staging project is required before any further promotion decision.

---

## 1. Executive Summary Matrix (Items 1–10)

| # | Audit Item | Status | Notes |
| --- | --- | --- | --- |
| 1 | Migration files `0000`–`0014` inventory & exact ordering | **PASS** | All 15 SQL files present in `supabase/migrations/` in strict lexicographical order `20260101000000`–`20260101001400`. |
| 2 | `0014` contains final `exchange_minor_lock()` (`service_role` bidirectional, `authenticated`/`anon` blocked both directions) | **PASS** | Static inspection confirms forced revert removed, allowlist + fail-closed JWT claim guard active. Live PG17 execution pending. |
| 3 | Dependencies, tables, functions, triggers, RLS policies, Storage objects | **PASS** | 36 tables, 23 functions, 12 triggers, 2 private buckets, 6 Storage policies, 4 Realtime tables, `extensions.pgcrypto`; 0 forward-dependency errors. |
| 4 | `0013` and `0014` separation & execution order | **PASS** | `0013` (multi-course schema + backfill) is cleanly separated prior to `0014` (security hardening). |
| 5 | `02_all_migrations.sql` consistency with `0000`–`0012` (excluding `0013`/`0014`) | **NOT VERIFIED** | `02_all_migrations.sql` does **not** exist in this repository snapshot, so its contents cannot be verified. |
| 6 | `02_post_migration_verify.sql` & `03_supplemental_security_verify.sql` are strictly `SELECT`-only | **PASS** | Lexer-verified: `02` has 11 `SELECT` statements (0 mutations); `03` has 12 `SELECT`/`WITH ... SELECT` statements (0 mutations). |
| 7 | Ordered Staging execution & per-stage verification runbook | **PASS** | Documented below and in `09_staging_execution_checklist.md`. |
| 8 | Client-side `is_minor` risk on initial `exchange_profiles` `INSERT` & remediation proposal | **PASS** | Risk verified in `src/routes/exchange/index.tsx:138` & `ExchangeGate.tsx:24`; server-side remediation proposed (no code modified). |
| 9 | Staging test plan (`authenticated`, `anon`, `service_role`, `exchange-audio` Storage) | **PASS** | Complete negative/positive test cases defined; live execution pending in Staging. |
| 10 | Live SQL execution on Staging Supabase PostgreSQL 17 | **NOT VERIFIED** | Explicitly out of scope for this static pre-flight check (no SQL executed, no Supabase connection). |

---

## 2. Exact File Inventory, Byte Sizes & SHA-256 Checksums

### 2.1 Migrations (`supabase/migrations/`)

| Order | File | Exact Size (bytes) | SHA-256 |
| --- | --- | ---: | --- |
| 0000 | `supabase/migrations/20260101000000_exchange_module.sql` | `16729` | `279c6757c73e6f21c8c78e0e92a84dcda259746943b91db0a053b32cd86592d6` |
| 0001 | `supabase/migrations/20260101000100_index_exchange_reports_match_id.sql` | `96` | `0e3e86c4112a576ff8441e6311d7a6d8e72c29f129977c78bb6ababb354e3e04` |
| 0002 | `supabase/migrations/20260101000200_revoke_trigger_function_execute.sql` | `272` | `024bc73f20c2ba0c3b86ebed44fd40cc1b70ed060053a8d912e777c1ad6d8df5` |
| 0003 | `supabase/migrations/20260101000300_reading_circles.sql` | `5643` | `569b1ea89c80b621125d41537afd779c827d71a299b6456bddd7d713f21e7d08` |
| 0004 | `supabase/migrations/20260101000400_apply_imported_schema.sql` | `69` | `8f158826103800ff0949f3558e3334ae167b4b3845bb3ef54faea24128f846dc` |
| 0005 | `supabase/migrations/20260101000500_life_to_lesson.sql` | `8376` | `2f4e0e5332b908b6bbd62e8495b99c7a7767c8da68d0fa877333f7779e6fc5c5` |
| 0006 | `supabase/migrations/20260101000600_personal_language_intelligence.sql` | `4488` | `45e988314f84e7740d30beff042caa4a955562907a5d5c73ecc7d4073c2c80bd` |
| 0007 | `supabase/migrations/20260101000700_ai_tutor_memory.sql` | `5780` | `a68f8331d9fe462e1d0a6790e7e323ae55dce28dd70add5a1e119093f1a7eef2` |
| 0008 | `supabase/migrations/20260101000800_ai_provider_settings.sql` | `2304` | `69f3f303378884bed5e4b3a10d44e0ee444287b71e12abc3f4517f8ef5a6ad6d` |
| 0009 | `supabase/migrations/20260101000900_human_ai_learning_loop.sql` | `25123` | `d2f1372720284a21929b13ba2f007cb08cc45b29ad24e993c87a7b11a779657d` |
| 0010 | `supabase/migrations/20260101001000_real_world_missions.sql` | `6680` | `a1e0254df33910823471554624bce4793bf8962bd12f171b9656b3eea33d5f29` |
| 0011 | `supabase/migrations/20260101001100_harden_mission_rewards.sql` | `11938` | `9944487a51a516a15680c85b4d3be2c68615e18ec9ac25e66b5526b9632f8664` |
| 0012 | `supabase/migrations/20260101001200_verified_language_passport.sql` | `15578` | `d94391034e391c17c3c0b3dde66249553db204103d6af50b7bf04cbf61bdf84c` |
| 0013 | `supabase/migrations/20260101001300_multi_course_foundation.sql` | `7865` | `32876465fae3bc3533f40b2130542f5210f69dfe1fdc7f79784d20137ee988c3` |
| 0014 | `supabase/migrations/20260101001400_security_hardening.sql` | `16191` | `9af848a6dd650cf76c4a723b3d51936fc0831f4163fb2e1a71753436ff1bf681` |

### 2.2 Verification Scripts (`supabase/verification/`)

| File | Exact Size (bytes) | SHA-256 |
| --- | ---: | --- |
| `supabase/verification/01_clean_project_preflight.sql` | `2189` | `bda12e0b7bb875e1ddb2331f90ff923ce11855c4749ff9115f4b290d8d9beee5` |
| `supabase/verification/02_post_migration_verify.sql` | `5128` | `7be6f27711924f2f3482489cfbac77364a2b0cfa257ec5a1f65a040dab73d293` |
| `supabase/verification/03_supplemental_security_verify.sql` | `19167` | `b566aff10cf26abb36b65bce7ca4f74e590a9162d4889e0989ef2fa653179e9b` |

---

## 3. Detailed Static Verification Findings

### 3.1 `0014` `exchange_minor_lock()` Final Version (`PASS`)
- Forced revert (`IF OLD.is_minor AND NOT NEW.is_minor THEN NEW.is_minor := true; END IF;`) is completely removed.
- Early exit only when `NEW.is_minor IS NOT DISTINCT FROM OLD.is_minor`.
- `current_user NOT IN ('service_role', 'postgres', 'supabase_admin')` immediately raises `'is_minor_immutable'`.
- `request.jwt.claims` (JSON) and `request.jwt.claim.role` (GUC) are parsed fail-closed (`json` + `jsonb` inside `EXCEPTION WHEN OTHERS`, object type check, exact 1 `'role'` key via `json_each`, `'string'` type, non-empty, conflict check between `request.jwt.claim.role` and `request.jwt.claims -> 'role'`, and strict `v_effective_role <> 'service_role'` rejection).
- Result:
  - `service_role` (and `postgres`/`supabase_admin` when JWT claims are absent or unambiguously `'service_role'`) can change `is_minor` in **both directions** (`false -> true` and `true -> false`).
  - `authenticated` and `anon` (both directly and indirectly via `SECURITY DEFINER`, as well as any unallowlisted role or invalid/conflicting JWT claims) are **blocked in both directions**.
- Preserves existing `exchange_minor_lock` trigger on `public.exchange_profiles`, `pg_proc.oid`, `REVOKE EXECUTE ... FROM PUBLIC, anon, authenticated`, and `SET search_path = public, pg_temp`.

### 3.2 Schema, Dependencies, Objects & Storage (`PASS`)
- **Statement-level forward dependencies**: 0 errors across all 15 files.
- **Tables (36 total)**:
  - `0000`: `exchange_profiles`, `exchange_blocks`, `exchange_matches`, `exchange_messages`, `exchange_reviews`, `exchange_reports`
  - `0003`: `reading_circles`, `reading_circle_members`, `reading_circle_notes`
  - `0005`: `life_sources`, `life_lessons`, `life_lesson_links`, `life_lesson_events`
  - `0006`: `learning_events`, `learner_intelligence_profiles`
  - `0007`: `tutor_memories`, `tutor_sessions`, `tutor_feedback`
  - `0008`: `app_admins`, `ai_provider_settings`
  - `0009`: `exchange_sessions`, `exchange_session_consents`, `exchange_session_notes`, `exchange_feedback_reports`, `exchange_shared_highlights`, `exchange_audit_events`
  - `0010`: `mission_attempts`, `mission_reward_claims`, `mission_preferences`
  - `0012`: `language_passports`, `passport_evidence_snapshots`, `passport_appeals`, `passport_share_links`, `passport_share_access_logs`
  - `0013`: `user_preferences`, `learning_courses`
- **Functions (23 unique public functions)**, **Triggers (12)**, **Private Storage Buckets (2: `exchange-audio`, `life-sources`) + 6 `storage.objects` policies**, **Realtime tables (4)**, and **`extensions.pgcrypto` (`0003`)** are all consistently defined and hardened in `0014`.

### 3.3 Separation of `0013` and `0014` (`PASS`)
- `0013` introduces `user_preferences` and `learning_courses` plus an idempotent backfill over `learning_events`, `tutor_sessions`, `mission_attempts`, `passport_evidence_snapshots`, `life_sources`, and `exchange_profiles`.
- `0014` applies security hardening across `0000`–`0012` objects (`exchange_profiles`, `exchange_matches`, `exchange_sessions`, `exchange_messages`, `storage.objects`, `reading_circles`, `life_lessons`, `passport_share_links`, and `search_path = public, pg_temp` on all `SECURITY DEFINER` functions).
- Keeping `0013` before `0014` avoids mixing feature schema/backfill with security policy changes and maintains strict migration ordering.

### 3.4 `02_all_migrations.sql` Check (`NOT VERIFIED`)
- `02_all_migrations.sql` is **not present** in this repository.
- Inside `supabase/migrations/`, `0000`–`0012`, `0013`, and `0014` remain separate files (`0013` and `0014` are not merged into `0000`–`0012`). However, any external `02_all_migrations.sql` bundle outside the repo must be checked separately before use, or skipped in favor of applying the 15 individual files in `supabase/migrations/` in exact order.

### 3.5 Read-Only Verification Scripts (`PASS`)
- `01_clean_project_preflight.sql`: 8 `SELECT` statements, 0 mutations.
- `02_post_migration_verify.sql`: 11 `SELECT` statements, 0 mutations.
- `03_supplemental_security_verify.sql`: 12 `SELECT` / `WITH ... SELECT` statements, 0 mutations. Section 10 validates `exchange_minor_lock()` normalized executable logic, execution ordering, absence of forced minor revert, trigger `tgtype` bitmask, OID binding, `search_path`, function grants, and `exchange_profiles.is_minor` column privileges.

---

## 4. Client-Side `is_minor` Risk on Initial `exchange_profiles` `INSERT`

### 4.1 Verified Risk (`src/routes/exchange/index.tsx` & `ExchangeGate.tsx`)
- In `src/components/lv/exchange/ExchangeGate.tsx:24`, `minor` is computed client-side as `profile.kind === "child"` from local browser profile state.
- In `src/routes/exchange/index.tsx:138`, initial profile creation sends:
  `supabase.from("exchange_profiles").insert({ ...row, user_id: user.id, is_minor: minor })`
- RLS policy `"Create own profile"` (`20260101000000_exchange_module.sql:122`, reaffirmed in `20260101001400_security_hardening.sql:136-139`) checks only `(SELECT auth.uid()) IS NOT NULL AND user_id = (SELECT auth.uid())`.
- `exchange_minor_lock()` is a `BEFORE UPDATE` trigger, not `BEFORE INSERT`.
- **Security Impact**:
  - An `authenticated` user without an existing `exchange_profiles` row can bypass the UI and send a direct PostgREST `INSERT` with `is_minor = true` (entering the minor-only matching/directory pool as an adult!) or `is_minor = false` (a minor self-declaring as an adult).
  - Because `0014` revokes `DELETE` and blocks `UPDATE` on `is_minor` for `authenticated`, that self-asserted initial `is_minor` value becomes permanently locked on the profile.

### 4.2 Safe Remediation Proposal (Do NOT Apply Now)
1. **Remove client-writable `is_minor` on `INSERT`**:
   - Revoke table-level `INSERT` from `authenticated` on `public.exchange_profiles` and grant column-level `INSERT` only on safe profile columns (excluding `is_minor`), OR block direct client `INSERT` entirely in favor of a server-side endpoint / `SECURITY DEFINER` RPC.
2. **Derive `is_minor` from a server-trusted source**:
   - Determine `is_minor` server-side from verified account/guardian metadata (e.g., server-verified birth date / parent-approved child-account record / signed `app_metadata` claim set only by `service_role`), never from client-supplied request bodies or `localStorage`.
3. **Add `BEFORE INSERT` database guard**:
   - Pair the `BEFORE UPDATE` trigger with a `BEFORE INSERT` guard (or `DEFAULT false` + column-level `INSERT` restriction) so `authenticated` / `anon` cannot directly supply `is_minor = true` via PostgREST `INSERT`.

---

## 5. Staging Test Matrix (To Execute on Staging DB Only)

1. **`anon` role**:
   - `SELECT`, `INSERT`, `UPDATE`, `DELETE` on all 36 public tables → denied (`permission denied`).
   - `EXECUTE` on all 23 public functions → denied.
   - `storage.objects` (`exchange-audio`, `life-sources`) upload/download → denied.
2. **`authenticated` role**:
   - `exchange_profiles`:
     - Before creating own profile: `SELECT` returns only own (0 rows), directory listing of other profiles blocked (`exchange_has_profile` = `false`).
     - `UPDATE` on mutable fields (`display_name`, `bio`, etc.) → succeeds.
     - `UPDATE` on `is_minor` (`false -> true` AND `true -> false`) → denied (column privilege error AND `exchange_minor_lock` `is_minor_immutable` if bypassed).
     - Indirect `UPDATE` on `is_minor` via `SECURITY DEFINER` with `request.jwt.claims = '{"role":"authenticated"}'` → blocked (`is_minor_immutable`).
     - `DELETE` on `exchange_profiles` → denied (`permission denied`).
   - `exchange_matches` / `exchange_sessions`: `UPDATE` on immutable columns (`user_1_id`, `user_2_id`, `match_id`, `created_by`, `ai_provider_label`, `retention_policy`) → denied.
   - `exchange_messages`: XSS/shortener link blocked (`unsafe_link_blocked`), invalid `audio_url` or mismatched `match_id` prefix blocked (`unsafe_audio_url_blocked`), >20 msgs/60s blocked (`rate_limit_exceeded`).
   - `exchange-audio` Storage:
     - Upload (`INSERT`) by active, non-blocked match participant at `<match_id>/<file>.webm` → allowed.
     - Upload by non-participant, blocked pair, non-active match (`pending`/`completed`/`declined`), or nested path `<match_id>/sub/<file>.webm` → denied.
     - Read (`SELECT`) by active or completed non-blocked match participant → allowed; by non-participant or blocked pair → denied.
   - `life-sources` Storage: upload/read/update/delete allowed only under `<auth.uid()>/<file>` (depth 1).
   - `mission_reward_claims`, `exchange_audit_events`, `ai_provider_settings`, `passport_share_links` column locks → verify client cannot tamper restricted columns/tables.
3. **`service_role` (and fail-closed edge cases)**:
   - `exchange_profiles.is_minor`: `false -> true` **succeeds**; `true -> false` **succeeds** (verified `is_minor = false` persisted!).
   - `postgres` / `service_role` with `request.jwt.claims = '{"role":"authenticated"}'` or `'{"role":"anon"}'` → **blocked** (`is_minor_immutable`).
   - `postgres` / `service_role` with invalid JSON, non-object JSON (`null`, `[]`), missing/duplicate `"role"`, or conflicting `request.jwt.claim.role` vs `request.jwt.claims` → **blocked** (`is_minor_immutable`).
   - `complete_mission_and_claim_reward(...)` and `record_passport_share_access(...)` → succeed under `service_role`, denied under `authenticated`/`anon`.
